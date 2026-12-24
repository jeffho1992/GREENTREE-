import type { DB, RentPayment, Tenancy } from "./types";
import { addDays, addMonths, daysUntil, newId, today } from "./db";

export type RentStatus = "paid" | "partial" | "overdue" | "due" | "upcoming";

export function paymentStatus(p: RentPayment, refDate?: string): RentStatus {
  if (p.paidDate) {
    return (p.paidAmount ?? p.amount) >= p.amount ? "paid" : "partial";
  }
  const d = daysUntil(p.dueDate, refDate);
  if (d < 0) return "overdue";
  if (d <= 7) return "due";
  return "upcoming";
}

export function effectiveRentForDate(tenancy: Tenancy, date: string): number {
  const reviews = [...(tenancy.rentReviews ?? [])].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
  if (reviews.length === 0) return tenancy.rentAmount;
  if (date < reviews[0].effectiveDate) return reviews[0].previousRent;
  let rent = reviews[0].previousRent;
  for (const r of reviews) {
    if (r.effectiveDate <= date) {
      rent = r.newRent;
    }
  }
  return rent;
}

export function generateSchedule(tenancy: Tenancy, from: string, periods?: number): RentPayment[] {
  const isMonthly = tenancy.rentFrequency === "monthly";
  const count = periods ?? (isMonthly ? 12 : 26);
  const out: RentPayment[] = [];
  for (let i = 0; i < count; i++) {
    const due = isMonthly ? addMonths(from, i) : addDays(from, i * 7);
    if (tenancy.endDate && due > tenancy.endDate) break;
    out.push({ id: newId(), tenancyId: tenancy.id, dueDate: due, amount: effectiveRentForDate(tenancy, due) });
  }
  return out;
}

export function applyTenancyRenewal(
  db: DB,
  tenancy: Tenancy,
  opts: {
    mode: "renew" | "periodic" | "section13";
    newEndDate?: string;
    newRent?: number;
    effectiveDate?: string;
    notes?: string;
    refDate?: string;
  }
) {
  const refDate = opts.refDate || today();
  const effectiveDate = opts.effectiveDate || refDate;

  // Sync headline rentAmount with any previously-scheduled review that is now effective
  tenancy.rentAmount = effectiveRentForDate(tenancy, refDate);

  const prevRent = effectiveRentForDate(tenancy, effectiveDate);
  const nextRent = opts.newRent && opts.newRent > 0 ? Number(opts.newRent) : prevRent;

  if (opts.mode === "periodic") {
    tenancy.isPeriodic = true;
    tenancy.endDate = undefined;
  } else if (opts.mode === "renew" && opts.newEndDate) {
    tenancy.isPeriodic = false;
    tenancy.endDate = opts.newEndDate;
    tenancy.status = "active";
  }

  if (nextRent !== prevRent) {
    tenancy.rentReviews = tenancy.rentReviews ?? [];
    tenancy.rentReviews.push({
      id: newId(),
      previousRent: prevRent,
      newRent: nextRent,
      effectiveDate,
      noticeServedDate: refDate,
      method: opts.mode === "section13" ? "section13" : opts.mode === "renew" ? "renewal" : "agreement",
      notes: opts.notes?.trim() || undefined,
    });

    // Recompute current headline rentAmount as of refDate
    tenancy.rentAmount = effectiveRentForDate(tenancy, refDate);

    // Reprice unpaid & partially-paid installments using effectiveRentForDate so later reviews stay intact
    for (const p of db.rentPayments) {
      if (p.tenancyId !== tenancy.id || p.dueDate < effectiveDate) continue;
      const isFullyPaid = Boolean(p.paidDate) && (p.paidAmount ?? p.amount) >= p.amount;
      if (!isFullyPaid) {
        p.amount = effectiveRentForDate(tenancy, p.dueDate);
      }
    }
  }

  if (opts.mode === "renew" || opts.mode === "periodic") {
    const existing = db.rentPayments.filter((p) => p.tenancyId === tenancy.id);
    const existingDates = new Set(existing.map((p) => p.dueDate));
    const existingMonths = new Set(existing.map((p) => p.dueDate.slice(0, 7)));
    const lastDue = existing.map((p) => p.dueDate).sort().at(-1);
    const isMonthly = tenancy.rentFrequency === "monthly";
    const upcomingTarget = isMonthly ? 12 : 26;

    // Jump near lastDue in O(1) while staying anchored to tenancy.startDate so month-end dates never drift
    let startIdx = 0;
    if (lastDue && lastDue > tenancy.startDate) {
      if (isMonthly) {
        const [sy, sm] = tenancy.startDate.split("-").map(Number);
        const [ly, lm] = lastDue.split("-").map(Number);
        startIdx = Math.max(0, (ly - sy) * 12 + (lm - sm));
      } else {
        startIdx = Math.max(0, Math.floor(daysUntil(lastDue, tenancy.startDate) / 7));
      }
    }

    let upcomingAdded = 0;
    for (let step = 0; step < 2000; step++) {
      const i = startIdx + step;
      const due = isMonthly ? addMonths(tenancy.startDate, i) : addDays(tenancy.startDate, i * 7);
      if (tenancy.endDate && due > tenancy.endDate) break;
      if (lastDue && due <= lastDue) continue;
      if (isMonthly && existingMonths.has(due.slice(0, 7))) continue;
      if (!existingDates.has(due)) {
        db.rentPayments.push({
          id: newId(),
          tenancyId: tenancy.id,
          dueDate: due,
          amount: effectiveRentForDate(tenancy, due),
        });
        existingDates.add(due);
        if (isMonthly) existingMonths.add(due.slice(0, 7));
      }
      if (due >= refDate) {
        upcomingAdded++;
        if (upcomingAdded >= upcomingTarget) break;
      }
    }
  }
}
