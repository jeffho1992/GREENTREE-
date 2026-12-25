import {
  activeTenancyForProperty,
  daysUntil,
  getProperty,
  outstandingAmount,
  today,
} from "./db";
import { complianceFor, countBadItems } from "./compliance";
import { locales } from "./i18n";
import { effectiveRentForDate, paymentStatus } from "./rent";
import type { DB } from "./types";

export interface MonthlyCashflowRow {
  month: string; // YYYY-MM
  rentBilled: number;
  rentCollected: number;
  arrears: number;
  expenses: number;
  netCashflow: number;
}

export interface ExpenseCategoryRow {
  category: string;
  amount: number;
  allowableAmount: number;
  sharePct: number;
  count: number;
}

export interface PropertyFinanceRow {
  propertyId: string;
  propertyName: string;
  rentBilled: number;
  rentCollected: number;
  collectionRatePct: number;
  arrears: number;
  expenses: number;
  netCashflow: number;
  propertyValue: number | null;
  grossYieldPct: number | null;
  netYieldPct: number | null;
}

export interface FinanceReport {
  from: string;
  to: string;
  generatedAt: string;
  totals: {
    rentBilled: number;
    rentCollected: number;
    collectionRatePct: number;
    arrears: number;
    expenses: number;
    allowableExpenses: number;
    netCashflow: number;
  };
  monthly: MonthlyCashflowRow[];
  byCategory: ExpenseCategoryRow[];
  byProperty: PropertyFinanceRow[];
}

export interface ArrearsAgingBuckets {
  days1to30: { count: number; amount: number };
  days31to60: { count: number; amount: number };
  daysOver60: { count: number; amount: number };
}

export interface DataReport {
  asOf: string;
  portfolio: {
    totalProperties: number;
    occupiedProperties: number;
    vacantProperties: number;
    occupancyRatePct: number;
    totalTenants: number;
    activeTenancies: number;
    monthlyRentRoll: number;
    avgMonthlyRent: number;
    totalPortfolioValue: number;
  };
  rentHealth: {
    paidCount: number;
    partialCount: number;
    overdueCount: number;
    dueCount: number;
    upcomingCount: number;
    totalOutstanding: number;
    collectionRatePct: number;
    aging: ArrearsAgingBuckets;
  };
  compliance: {
    compliantProperties: number;
    nonCompliantProperties: number;
    complianceScorePct: number;
    expiringDocs60d: number;
    expiredDocs: number;
    totalDocuments: number;
  };
  maintenance: {
    totalTickets: number;
    openTickets: number;
    resolvedTickets: number;
    highOrEmergencyOpen: number;
    avgResolutionDays: number | null;
    totalSpend: number;
    byCategory: Array<{ category: string; count: number; spend: number }>;
  };
  inspections: {
    total: number;
    checkIn: number;
    routine: number;
    checkOut: number;
  };
  propertyMatrix: Array<{
    propertyId: string;
    propertyName: string;
    postcode: string;
    occupied: boolean;
    monthlyRent: number;
    overdueAmount: number;
    openRepairs: number;
    complianceIssues: number;
    totalExpenses: number;
  }>;
}

export type ExportDataset =
  | "properties"
  | "tenants"
  | "tenancies"
  | "rent"
  | "expenses"
  | "maintenance"
  | "documents"
  | "inspections";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function defaultRange(now: string): { from: string; to: string } {
  const [y, m] = now.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 12, 1));
  const sy = start.getUTCFullYear();
  const sm = String(start.getUTCMonth() + 1).padStart(2, "0");
  return { from: `${sy}-${sm}-01`, to: now };
}

function listMonths(from: string, to: string): string[] {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  if (!fy || !fm || !ty || !tm) return [];
  if (fy > ty || (fy === ty && fm > tm)) return [];
  const totalMonths = Math.min((ty - fy) * 12 + (tm - fm) + 1, 1200);
  const months: string[] = [];
  let y = fy;
  let m = fm;
  for (let i = 0; i < totalMonths; i++) {
    months.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

export function csvCell(v: string | number | boolean | null | undefined, numeric = false): string {
  const raw = String(v ?? "");
  const safe = !numeric && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildFinanceReport(
  db: DB,
  opts?: { from?: string; to?: string; now?: string }
): FinanceReport {
  const now = opts?.now ?? today();
  const def = defaultRange(now);
  const from = opts?.from && /^\d{4}-\d{2}-\d{2}$/.test(opts.from) ? opts.from : def.from;
  const to = opts?.to && /^\d{4}-\d{2}-\d{2}$/.test(opts.to) ? opts.to : def.to;

  const tenancyToProp = new Map(db.tenancies.map((t) => [t.id, t.propertyId]));
  const months = listMonths(from, to);
  const monthMap = new Map<string, MonthlyCashflowRow>();
  for (const m of months) {
    monthMap.set(m, { month: m, rentBilled: 0, rentCollected: 0, arrears: 0, expenses: 0, netCashflow: 0 });
  }

  let totalBilled = 0;
  let totalBilledCollected = 0;
  let totalCollected = 0;
  let totalArrears = 0;

  const propBilled = new Map<string, number>();
  const propBilledCollected = new Map<string, number>();
  const propCollected = new Map<string, number>();
  const propArrears = new Map<string, number>();
  const propExpenses = new Map<string, number>();

  for (const p of db.rentPayments) {
    const pid = tenancyToProp.get(p.tenancyId);
    if (p.dueDate >= from && p.dueDate <= to) {
      const m = p.dueDate.slice(0, 7);
      const row = monthMap.get(m);
      const out = outstandingAmount(p);
      const paidTowardBill = Math.min(p.amount, p.paidAmount ?? (p.paidDate ? p.amount : 0));
      totalBilled += p.amount;
      totalBilledCollected += paidTowardBill;
      if (row) row.rentBilled += p.amount;
      if (pid) {
        propBilled.set(pid, (propBilled.get(pid) ?? 0) + p.amount);
        propBilledCollected.set(pid, (propBilledCollected.get(pid) ?? 0) + paidTowardBill);
      }
      if (p.dueDate < now && out > 0) {
        totalArrears += out;
        if (row) row.arrears += out;
        if (pid) propArrears.set(pid, (propArrears.get(pid) ?? 0) + out);
      }
    }
    if (p.paidDate && p.paidDate >= from && p.paidDate <= to) {
      const amt = p.paidAmount ?? p.amount;
      const m = p.paidDate.slice(0, 7);
      const row = monthMap.get(m);
      totalCollected += amt;
      if (row) row.rentCollected += amt;
      if (pid) propCollected.set(pid, (propCollected.get(pid) ?? 0) + amt);
    }
  }

  let totalExpenses = 0;
  let totalAllowable = 0;
  const catMap = new Map<string, { amount: number; allowable: number; count: number }>();

  for (const e of db.expenses) {
    if (e.date < from || e.date > to) continue;
    totalExpenses += e.amount;
    if (e.allowableForTax) totalAllowable += e.amount;
    const m = e.date.slice(0, 7);
    const row = monthMap.get(m);
    if (row) row.expenses += e.amount;
    propExpenses.set(e.propertyId, (propExpenses.get(e.propertyId) ?? 0) + e.amount);

    const cur = catMap.get(e.category) ?? { amount: 0, allowable: 0, count: 0 };
    cur.amount += e.amount;
    if (e.allowableForTax) cur.allowable += e.amount;
    cur.count += 1;
    catMap.set(e.category, cur);
  }

  const monthly: MonthlyCashflowRow[] = Array.from(monthMap.values()).map((r) => ({
    month: r.month,
    rentBilled: round2(r.rentBilled),
    rentCollected: round2(r.rentCollected),
    arrears: round2(r.arrears),
    expenses: round2(r.expenses),
    netCashflow: round2(r.rentCollected - r.expenses),
  }));

  const byCategory: ExpenseCategoryRow[] = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      amount: round2(v.amount),
      allowableAmount: round2(v.allowable),
      sharePct: totalExpenses > 0 ? round2((v.amount / totalExpenses) * 100) : 0,
      count: v.count,
    }))
    .sort((a, b) => b.amount - a.amount);

  const byProperty: PropertyFinanceRow[] = db.properties.map((prop) => {
    const billed = round2(propBilled.get(prop.id) ?? 0);
    const billedCollected = round2(propBilledCollected.get(prop.id) ?? 0);
    const collected = round2(propCollected.get(prop.id) ?? 0);
    const arrears = round2(propArrears.get(prop.id) ?? 0);
    const expenses = round2(propExpenses.get(prop.id) ?? 0);
    const net = round2(collected - expenses);
    const val = prop.currentValue || prop.purchasePrice || null;
    return {
      propertyId: prop.id,
      propertyName: prop.name,
      rentBilled: billed,
      rentCollected: collected,
      collectionRatePct: billed > 0 ? round2((billedCollected / billed) * 100) : 100,
      arrears,
      expenses,
      netCashflow: net,
      propertyValue: val,
      grossYieldPct: val && val > 0 ? round2((collected / val) * 100) : null,
      netYieldPct: val && val > 0 ? round2((net / val) * 100) : null,
    };
  });

  return {
    from,
    to,
    generatedAt: now,
    totals: {
      rentBilled: round2(totalBilled),
      rentCollected: round2(totalCollected),
      collectionRatePct: totalBilled > 0 ? round2((totalBilledCollected / totalBilled) * 100) : 100,
      arrears: round2(totalArrears),
      expenses: round2(totalExpenses),
      allowableExpenses: round2(totalAllowable),
      netCashflow: round2(totalCollected - totalExpenses),
    },
    monthly,
    byCategory,
    byProperty,
  };
}

export function buildDataReport(db: DB, now = today()): DataReport {
  const activeTenancies = db.tenancies.filter((t) => t.status === "active");
  const occupiedPropIds = new Set(activeTenancies.map((t) => t.propertyId));
  const totalProperties = db.properties.length;
  const occupiedProperties = db.properties.filter((p) => occupiedPropIds.has(p.id)).length;
  const vacantProperties = totalProperties - occupiedProperties;
  const occupancyRatePct = totalProperties > 0 ? round2((occupiedProperties / totalProperties) * 100) : 0;

  const monthlyRentRoll = round2(
    activeTenancies.reduce((sum, x) => {
      const r = effectiveRentForDate(x, now);
      return sum + (x.rentFrequency === "weekly" ? (r * 52) / 12 : r);
    }, 0)
  );
  const avgMonthlyRent = occupiedProperties > 0 ? round2(monthlyRentRoll / occupiedProperties) : 0;
  const totalPortfolioValue = round2(
    db.properties.reduce((s, p) => s + (p.currentValue || p.purchasePrice || 0), 0)
  );

  let paidCount = 0;
  let partialCount = 0;
  let overdueCount = 0;
  let dueCount = 0;
  let upcomingCount = 0;
  let totalOutstanding = 0;
  let dueOrPastBilled = 0;
  let dueOrPastPaid = 0;
  const aging: ArrearsAgingBuckets = {
    days1to30: { count: 0, amount: 0 },
    days31to60: { count: 0, amount: 0 },
    daysOver60: { count: 0, amount: 0 },
  };
  const propOverdue = new Map<string, number>();
  const tenancyToProp = new Map(db.tenancies.map((t) => [t.id, t.propertyId]));

  for (const p of db.rentPayments) {
    const st = paymentStatus(p, now);
    const out = outstandingAmount(p);
    if (st === "paid") paidCount++;
    else if (st === "partial") partialCount++;
    else if (st === "overdue") overdueCount++;
    else if (st === "due") dueCount++;
    else upcomingCount++;

    if (p.dueDate <= now) {
      dueOrPastBilled += p.amount;
      dueOrPastPaid += Math.min(p.amount, p.paidAmount ?? (p.paidDate ? p.amount : 0));
    }

    if (out > 0 && p.dueDate <= now) {
      totalOutstanding += out;
      const pid = tenancyToProp.get(p.tenancyId);
      if (pid) propOverdue.set(pid, (propOverdue.get(pid) ?? 0) + out);
    }

    if ((st === "overdue" || (st === "partial" && p.dueDate < now)) && out > 0) {
      const overdueDays = Math.abs(daysUntil(p.dueDate, now));
      if (overdueDays <= 30) {
        aging.days1to30.count++;
        aging.days1to30.amount = round2(aging.days1to30.amount + out);
      } else if (overdueDays <= 60) {
        aging.days31to60.count++;
        aging.days31to60.amount = round2(aging.days31to60.amount + out);
      } else {
        aging.daysOver60.count++;
        aging.daysOver60.amount = round2(aging.daysOver60.amount + out);
      }
    }
  }

  let compliantProperties = 0;
  const propComplianceIssues = new Map<string, number>();
  for (const prop of db.properties) {
    const bad = countBadItems(complianceFor(db, prop, activeTenancyForProperty(db, prop.id), locales.en));
    propComplianceIssues.set(prop.id, bad);
    if (bad === 0) compliantProperties++;
  }
  const nonCompliantProperties = totalProperties - compliantProperties;
  const complianceScorePct = totalProperties > 0 ? round2((compliantProperties / totalProperties) * 100) : 100;

  let expiringDocs60d = 0;
  let expiredDocs = 0;
  for (const d of db.documents) {
    if (!d.expiryDate) continue;
    const delta = daysUntil(d.expiryDate, now);
    if (delta < 0) expiredDocs++;
    else if (delta <= 60) expiringDocs60d++;
  }

  const openTickets = db.maintenanceTickets.filter((m) => m.status !== "resolved");
  const resolvedTickets = db.maintenanceTickets.filter((m) => m.status === "resolved");
  const highOrEmergencyOpen = openTickets.filter((m) => m.priority === "high" || m.priority === "emergency").length;
  const resDays: number[] = [];
  for (const m of resolvedTickets) {
    if (m.resolvedDate && m.reportedDate) {
      const diff = Math.max(0, daysUntil(m.resolvedDate, m.reportedDate));
      resDays.push(diff);
    }
  }
  const avgResolutionDays =
    resDays.length > 0 ? round2(resDays.reduce((a, b) => a + b, 0) / resDays.length) : null;

  const maintCatMap = new Map<string, { count: number; spend: number }>();
  let totalMaintSpend = 0;
  for (const m of db.maintenanceTickets) {
    const spend = m.actualCost ?? 0;
    totalMaintSpend += spend;
    const cur = maintCatMap.get(m.category) ?? { count: 0, spend: 0 };
    cur.count++;
    cur.spend += spend;
    maintCatMap.set(m.category, cur);
  }

  const propertyMatrix = db.properties.map((prop) => {
    const act = activeTenancyForProperty(db, prop.id);
    const monthlyRent = act
      ? round2(
          act.rentFrequency === "weekly"
            ? (effectiveRentForDate(act, now) * 52) / 12
            : effectiveRentForDate(act, now)
        )
      : 0;
    return {
      propertyId: prop.id,
      propertyName: prop.name,
      postcode: prop.postcode,
      occupied: Boolean(act),
      monthlyRent,
      overdueAmount: round2(propOverdue.get(prop.id) ?? 0),
      openRepairs: openTickets.filter((m) => m.propertyId === prop.id).length,
      complianceIssues: propComplianceIssues.get(prop.id) ?? 0,
      totalExpenses: round2(
        db.expenses.filter((e) => e.propertyId === prop.id).reduce((s, e) => s + e.amount, 0)
      ),
    };
  });

  return {
    asOf: now,
    portfolio: {
      totalProperties,
      occupiedProperties,
      vacantProperties,
      occupancyRatePct,
      totalTenants: db.tenants.length,
      activeTenancies: activeTenancies.length,
      monthlyRentRoll,
      avgMonthlyRent,
      totalPortfolioValue,
    },
    rentHealth: {
      paidCount,
      partialCount,
      overdueCount,
      dueCount,
      upcomingCount,
      totalOutstanding: round2(totalOutstanding),
      collectionRatePct: dueOrPastBilled > 0 ? round2((dueOrPastPaid / dueOrPastBilled) * 100) : 100,
      aging,
    },
    compliance: {
      compliantProperties,
      nonCompliantProperties,
      complianceScorePct,
      expiringDocs60d,
      expiredDocs,
      totalDocuments: db.documents.length,
    },
    maintenance: {
      totalTickets: db.maintenanceTickets.length,
      openTickets: openTickets.length,
      resolvedTickets: resolvedTickets.length,
      highOrEmergencyOpen,
      avgResolutionDays,
      totalSpend: round2(totalMaintSpend),
      byCategory: Array.from(maintCatMap.entries())
        .map(([category, v]) => ({ category, count: v.count, spend: round2(v.spend) }))
        .sort((a, b) => b.count - a.count),
    },
    inspections: {
      total: db.inspections.length,
      checkIn: db.inspections.filter((i) => i.type === "check_in").length,
      routine: db.inspections.filter((i) => i.type === "routine").length,
      checkOut: db.inspections.filter((i) => i.type === "check_out").length,
    },
    propertyMatrix,
  };
}

export function financeReportToCsv(report: FinanceReport): string {
  const lines: string[] = [
    ["Section", "Period_Or_Name", "Rent_Billed_GBP", "Rent_Collected_GBP", "Arrears_GBP", "Expenses_GBP", "Net_Cashflow_GBP", "Rate_Or_Yield_Pct"].join(","),
  ];
  for (const m of report.monthly) {
    lines.push(
      [
        csvCell("MONTHLY"),
        csvCell(m.month),
        csvCell(m.rentBilled.toFixed(2), true),
        csvCell(m.rentCollected.toFixed(2), true),
        csvCell(m.arrears.toFixed(2), true),
        csvCell(m.expenses.toFixed(2), true),
        csvCell(m.netCashflow.toFixed(2), true),
        csvCell(m.rentBilled > 0 ? ((m.rentCollected / m.rentBilled) * 100).toFixed(1) : "100.0", true),
      ].join(",")
    );
  }
  for (const p of report.byProperty) {
    lines.push(
      [
        csvCell("PROPERTY"),
        csvCell(p.propertyName),
        csvCell(p.rentBilled.toFixed(2), true),
        csvCell(p.rentCollected.toFixed(2), true),
        csvCell(p.arrears.toFixed(2), true),
        csvCell(p.expenses.toFixed(2), true),
        csvCell(p.netCashflow.toFixed(2), true),
        csvCell(p.netYieldPct !== null ? p.netYieldPct.toFixed(2) : "", true),
      ].join(",")
    );
  }
  return lines.join("\n") + "\n";
}

export function dataReportToCsv(report: DataReport): string {
  const lines: string[] = [
    ["Property", "Postcode", "Occupied", "Monthly_Rent_GBP", "Overdue_GBP", "Open_Repairs", "Compliance_Issues", "Total_Expenses_GBP"].join(","),
  ];
  for (const p of report.propertyMatrix) {
    lines.push(
      [
        csvCell(p.propertyName),
        csvCell(p.postcode),
        csvCell(p.occupied ? "YES" : "NO"),
        csvCell(p.monthlyRent.toFixed(2), true),
        csvCell(p.overdueAmount.toFixed(2), true),
        csvCell(p.openRepairs, true),
        csvCell(p.complianceIssues, true),
        csvCell(p.totalExpenses.toFixed(2), true),
      ].join(",")
    );
  }
  return lines.join("\n") + "\n";
}

export function exportDatasetCsv(db: DB, dataset: ExportDataset): string {
  const rows: string[] = [];
  if (dataset === "properties") {
    rows.push(["ID", "Name", "Address", "City", "Postcode", "Type", "Bedrooms", "Has_Gas", "Purchase_Price", "Current_Value"].join(","));
    for (const p of db.properties) {
      rows.push(
        [
          csvCell(p.id),
          csvCell(p.name),
          csvCell(p.addressLine1),
          csvCell(p.city),
          csvCell(p.postcode),
          csvCell(p.propertyType),
          csvCell(p.bedrooms, true),
          csvCell(p.hasGas ? "YES" : "NO"),
          csvCell(p.purchasePrice ?? "", true),
          csvCell(p.currentValue ?? "", true),
        ].join(",")
      );
    }
  } else if (dataset === "tenants") {
    rows.push(["ID", "Name", "Email", "Phone", "Referencing_Status", "Guarantor_Name", "Credit_Check_Passed"].join(","));
    for (const t of db.tenants) {
      rows.push(
        [
          csvCell(t.id),
          csvCell(t.name),
          csvCell(t.email ?? ""),
          csvCell(t.phone ?? ""),
          csvCell(t.referencingStatus ?? ""),
          csvCell(t.guarantorName ?? ""),
          csvCell(t.creditCheckPassed ? "YES" : "NO"),
        ].join(",")
      );
    }
  } else if (dataset === "tenancies") {
    rows.push(["ID", "Property", "Start_Date", "End_Date", "Rent_Amount", "Frequency", "Deposit_Amount", "Deposit_Scheme", "Status"].join(","));
    for (const t of db.tenancies) {
      rows.push(
        [
          csvCell(t.id),
          csvCell(getProperty(db, t.propertyId)?.name ?? t.propertyId),
          csvCell(t.startDate),
          csvCell(t.endDate ?? ""),
          csvCell(t.rentAmount.toFixed(2), true),
          csvCell(t.rentFrequency),
          csvCell((t.depositAmount ?? 0).toFixed(2), true),
          csvCell(t.depositScheme ?? ""),
          csvCell(t.status),
        ].join(",")
      );
    }
  } else if (dataset === "rent") {
    const tenancyToProp = new Map(db.tenancies.map((t) => [t.id, t.propertyId]));
    rows.push(["ID", "Property", "Due_Date", "Amount_GBP", "Paid_Date", "Paid_Amount_GBP", "Outstanding_GBP", "Status", "Method"].join(","));
    for (const p of db.rentPayments) {
      const pid = tenancyToProp.get(p.tenancyId);
      rows.push(
        [
          csvCell(p.id),
          csvCell(pid ? getProperty(db, pid)?.name ?? "" : ""),
          csvCell(p.dueDate),
          csvCell(p.amount.toFixed(2), true),
          csvCell(p.paidDate ?? ""),
          csvCell(p.paidAmount !== undefined ? p.paidAmount.toFixed(2) : "", true),
          csvCell(outstandingAmount(p).toFixed(2), true),
          csvCell(paymentStatus(p)),
          csvCell(p.method ?? ""),
        ].join(",")
      );
    }
  } else if (dataset === "expenses") {
    rows.push(["ID", "Date", "Property", "Category", "Description", "Vendor", "Amount_GBP", "Allowable_For_Tax"].join(","));
    for (const e of db.expenses) {
      rows.push(
        [
          csvCell(e.id),
          csvCell(e.date),
          csvCell(getProperty(db, e.propertyId)?.name ?? e.propertyId),
          csvCell(e.category),
          csvCell(e.description),
          csvCell(e.vendor ?? ""),
          csvCell(e.amount.toFixed(2), true),
          csvCell(e.allowableForTax ? "YES" : "NO"),
        ].join(",")
      );
    }
  } else if (dataset === "maintenance") {
    rows.push(["ID", "Property", "Title", "Category", "Priority", "Status", "Reported_Date", "Resolved_Date", "Contractor", "Actual_Cost_GBP"].join(","));
    for (const m of db.maintenanceTickets) {
      rows.push(
        [
          csvCell(m.id),
          csvCell(getProperty(db, m.propertyId)?.name ?? m.propertyId),
          csvCell(m.title),
          csvCell(m.category),
          csvCell(m.priority),
          csvCell(m.status),
          csvCell(m.reportedDate),
          csvCell(m.resolvedDate ?? ""),
          csvCell(m.contractorName ?? ""),
          csvCell(m.actualCost !== undefined ? m.actualCost.toFixed(2) : "", true),
        ].join(",")
      );
    }
  } else if (dataset === "documents") {
    rows.push(["ID", "Property", "Type", "Name", "Issue_Date", "Expiry_Date", "File_Name"].join(","));
    for (const d of db.documents) {
      rows.push(
        [
          csvCell(d.id),
          csvCell(getProperty(db, d.propertyId)?.name ?? d.propertyId),
          csvCell(d.type),
          csvCell(d.name),
          csvCell(d.issueDate ?? ""),
          csvCell(d.expiryDate ?? ""),
          csvCell(d.fileName),
        ].join(",")
      );
    }
  } else if (dataset === "inspections") {
    rows.push(["ID", "Property", "Type", "Date", "Inspector", "Gas_Meter", "Electric_Meter", "Water_Meter", "Keys"].join(","));
    for (const i of db.inspections) {
      rows.push(
        [
          csvCell(i.id),
          csvCell(getProperty(db, i.propertyId)?.name ?? i.propertyId),
          csvCell(i.type),
          csvCell(i.date),
          csvCell(i.inspector ?? ""),
          csvCell(i.gasMeter ?? ""),
          csvCell(i.electricMeter ?? ""),
          csvCell(i.waterMeter ?? ""),
          csvCell(i.keysHandedOver ?? ""),
        ].join(",")
      );
    }
  }
  return rows.join("\n") + "\n";
}
