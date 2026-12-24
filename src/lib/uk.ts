import type { DB, ExpenseCategory, Property, Tenancy } from "./types";
import { addDays, daysUntil, today } from "./db";
import { complianceFor } from "./compliance";
import { locales } from "./i18n";

export function annualRentOf(rentAmount: number, rentFrequency: "monthly" | "weekly"): number {
  return rentFrequency === "monthly" ? rentAmount * 12 : rentAmount * 52;
}

export function weeklyRentOf(rentAmount: number, rentFrequency: "monthly" | "weekly"): number {
  return rentFrequency === "monthly" ? (rentAmount * 12) / 52 : rentAmount;
}

/** Tenant Fees Act 2019: Holding deposit capped at 1 week's rent. */
export function maxHoldingDeposit(rentAmount: number, rentFrequency: "monthly" | "weekly"): number {
  return Math.floor(weeklyRentOf(rentAmount, rentFrequency) * 100) / 100;
}

/** Tenant Fees Act 2019: Security deposit capped at 5 weeks' rent (< £50k/yr) or 6 weeks (>= £50k/yr). */
export function maxSecurityDeposit(rentAmount: number, rentFrequency: "monthly" | "weekly"): {
  weeks: 5 | 6;
  maxAmount: number;
} {
  const annual = annualRentOf(rentAmount, rentFrequency);
  const weeks: 5 | 6 = annual >= 50000 ? 6 : 5;
  const maxAmount = Math.floor(weeklyRentOf(rentAmount, rentFrequency) * weeks * 100) / 100;
  return { weeks, maxAmount };
}

export interface DepositComplianceResult {
  holdingDepositCap: number;
  holdingDepositExceedsCap: boolean;
  securityDepositCap: number;
  securityDepositWeeks: 5 | 6;
  securityDepositExceedsCap: boolean;
  protectionDeadline: string; // startDate + 30 days
  daysToProtectionDeadline: number;
  protectionOverdue: boolean;
}

export function checkDepositCompliance(tenancy: Tenancy, refDate = today()): DepositComplianceResult {
  const holdingDepositCap = maxHoldingDeposit(tenancy.rentAmount, tenancy.rentFrequency);
  const holdingDepositExceedsCap =
    (tenancy.holdingDepositAmount ?? 0) > holdingDepositCap + 0.01;

  const { weeks: securityDepositWeeks, maxAmount: securityDepositCap } = maxSecurityDeposit(
    tenancy.rentAmount,
    tenancy.rentFrequency
  );
  const securityDepositExceedsCap =
    (tenancy.depositAmount ?? 0) > securityDepositCap + 0.01;

  const receivedBase = tenancy.depositReceivedDate || tenancy.startDate;
  const protectionDeadline = addDays(receivedBase, 30);
  const daysToProtectionDeadline = daysUntil(protectionDeadline, refDate);
  const hasDeposit = (tenancy.depositAmount ?? 0) > 0;
  const isProtected = Boolean(tenancy.depositProtectedDate) && tenancy.depositScheme !== "none";
  const protectionOverdue = hasDeposit && !isProtected && daysToProtectionDeadline < 0;

  return {
    holdingDepositCap,
    holdingDepositExceedsCap,
    securityDepositCap,
    securityDepositWeeks,
    securityDepositExceedsCap,
    protectionDeadline,
    daysToProtectionDeadline,
    protectionOverdue,
  };
}

export interface NoticeReadiness {
  ready: boolean;
  blockers: { key: string; label: string; reason: string }[];
}

/**
 * Checks whether statutory England preconditions are satisfied before serving a notice
 * (Gas Safety if applicable, EPC, EICR, Deposit Protected & Prescribed Info, How to Rent,
 * Right to Rent, and Licence if applicable).
 */
export function checkNoticeReadiness(db: DB, property: Property, tenancy: Tenancy): NoticeReadiness {
  const items = complianceFor(db, property, tenancy, locales.en);
  const statutoryKeys = new Set([
    "gas",
    "epc",
    "eicr",
    "deposit",
    "depositInfo",
    "howToRent",
    "rightToRent",
    "licence",
  ]);
  const blockers: { key: string; label: string; reason: string }[] = [];
  for (const item of items) {
    if (!statutoryKeys.has(item.key)) continue;
    if (item.status === "missing" || item.status === "expired") {
      blockers.push({
        key: item.key,
        label: item.label,
        reason: item.status === "expired" ? `Expired (${item.detail ?? "overdue"})` : "Missing",
      });
    }
  }
  const dep = checkDepositCompliance(tenancy);
  if (dep.securityDepositExceedsCap) {
    blockers.push({
      key: "depositCap",
      label: "Tenant Fees Act Deposit Cap",
      reason: `Exceeds ${dep.securityDepositWeeks}-week cap (£${dep.securityDepositCap.toFixed(2)})`,
    });
  }
  return { ready: blockers.length === 0, blockers };
}

/** Current UK tax year start year (6 April – 5 April). */
export function currentUkTaxYearStart(refDate = today()): number {
  const [y, m, d] = refDate.split("-").map(Number);
  if (m < 4 || (m === 4 && d < 6)) return y - 1;
  return y;
}

export function ukTaxYearRange(taxYearStart: number): { from: string; to: string; label: string } {
  return {
    from: `${taxYearStart}-04-06`,
    to: `${taxYearStart + 1}-04-05`,
    label: `${taxYearStart}/${String(taxYearStart + 1).slice(-2)}`,
  };
}

export interface PropertyFinanceSummary {
  propertyId: string;
  propertyName: string;
  propertyValue: number | null;
  rentCollected: number;
  expensesTotal: number;
  allowableExpenses: number;
  netProfit: number;
  grossYieldPct: number | null;
  netYieldPct: number | null;
}

export interface TaxYearSummary {
  taxYearStart: number;
  label: string;
  from: string;
  to: string;
  totalRentCollected: number;
  totalExpenses: number;
  totalAllowableExpenses: number;
  netTaxableProfit: number;
  byCategory: Record<ExpenseCategory, number>;
  byProperty: PropertyFinanceSummary[];
}

export function computeTaxYearSummary(db: DB, taxYearStart: number): TaxYearSummary {
  const { from, to, label } = ukTaxYearRange(taxYearStart);
  const byCategory: Record<ExpenseCategory, number> = {
    repairs: 0,
    insurance: 0,
    certificates: 0,
    mortgage_interest: 0,
    licence: 0,
    management: 0,
    utilities: 0,
    other: 0,
  };

  const tenancyToProp = new Map<string, string>();
  for (const t of db.tenancies) tenancyToProp.set(t.id, t.propertyId);

  const rentByProp = new Map<string, number>();
  let totalRentCollected = 0;
  for (const p of db.rentPayments) {
    if (!p.paidDate) continue;
    if (p.paidDate < from || p.paidDate > to) continue;
    const paid = p.paidAmount ?? p.amount;
    totalRentCollected += paid;
    const pid = tenancyToProp.get(p.tenancyId);
    if (pid) rentByProp.set(pid, (rentByProp.get(pid) ?? 0) + paid);
  }

  const expByProp = new Map<string, { total: number; allowable: number }>();
  let totalExpenses = 0;
  let totalAllowableExpenses = 0;
  for (const e of db.expenses) {
    if (e.date < from || e.date > to) continue;
    totalExpenses += e.amount;
    byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount;
    if (e.allowableForTax) totalAllowableExpenses += e.amount;
    const cur = expByProp.get(e.propertyId) ?? { total: 0, allowable: 0 };
    cur.total += e.amount;
    if (e.allowableForTax) cur.allowable += e.amount;
    expByProp.set(e.propertyId, cur);
  }

  const byProperty: PropertyFinanceSummary[] = db.properties.map((prop) => {
    const rentCollected = Number((rentByProp.get(prop.id) ?? 0).toFixed(2));
    const exp = expByProp.get(prop.id) ?? { total: 0, allowable: 0 };
    const expensesTotal = Number(exp.total.toFixed(2));
    const allowableExpenses = Number(exp.allowable.toFixed(2));
    const netProfit = Number((rentCollected - expensesTotal).toFixed(2));
    const propertyValue = prop.currentValue || prop.purchasePrice || null;
    const grossYieldPct =
      propertyValue && propertyValue > 0 ? Number(((rentCollected / propertyValue) * 100).toFixed(2)) : null;
    const netYieldPct =
      propertyValue && propertyValue > 0 ? Number(((netProfit / propertyValue) * 100).toFixed(2)) : null;
    return {
      propertyId: prop.id,
      propertyName: prop.name,
      propertyValue,
      rentCollected,
      expensesTotal,
      allowableExpenses,
      netProfit,
      grossYieldPct,
      netYieldPct,
    };
  });

  return {
    taxYearStart,
    label,
    from,
    to,
    totalRentCollected: Number(totalRentCollected.toFixed(2)),
    totalExpenses: Number(totalExpenses.toFixed(2)),
    totalAllowableExpenses: Number(totalAllowableExpenses.toFixed(2)),
    netTaxableProfit: Number((totalRentCollected - totalAllowableExpenses).toFixed(2)),
    byCategory,
    byProperty,
  };
}
