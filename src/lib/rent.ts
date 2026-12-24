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
  let rent = tenancy.rentAmount;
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

    // Only update current headline rentAmount when effective immediately (not future-dated)
    if (effectiveDate <= refDate) {
      tenancy.rentAmount = nextRent;
    }

    // Update unpaid AND partially-paid installments from effectiveDate onwards
    for (const p of db.rentPayments) {
      if (p.tenancyId !== tenancy.id || p.dueDate < effectiveDate) continue;
      const isFullyPaid = Boolean(p.paidDate) && (p.paidAmount ?? p.amount) >= p.amount;
      if (!isFullyPaid) {
        p.amount = nextRent;
      }
    }
  }

  if (opts.mode === "renew" || opts.mode === "periodic") {
    const existing = db.rentPayments
      .filter((p) => p.tenancyId === tenancy.id)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const last = existing[existing.length - 1];
    const startFrom = !last
      ? tenancy.startDate
      : tenancy.rentFrequency === "monthly"
        ? addMonths(last.dueDate, 1)
        : addDays(last.dueDate, 7);
    const extra = generateSchedule(tenancy, startFrom, 12).filter(
      (s) => !existing.some((e) => e.dueDate === s.dueDate)
    );
    db.rentPayments.push(...extra);
  }
}
