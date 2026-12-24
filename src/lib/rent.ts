import type { RentPayment, Tenancy } from "./types";
import { addDays, addMonths, daysUntil, newId } from "./db";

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

export function generateSchedule(tenancy: Tenancy, from: string, periods?: number): RentPayment[] {
  const isMonthly = tenancy.rentFrequency === "monthly";
  const count = periods ?? (isMonthly ? 12 : 26);
  const out: RentPayment[] = [];
  for (let i = 0; i < count; i++) {
    const due = isMonthly ? addMonths(from, i) : addDays(from, i * 7);
    if (tenancy.endDate && due > tenancy.endDate) break;
    out.push({ id: newId(), tenancyId: tenancy.id, dueDate: due, amount: tenancy.rentAmount });
  }
  return out;
}
