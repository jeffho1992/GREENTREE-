import { apiJson, apiOptions, requireAuth } from "@/lib/api";
import { complianceFor, countBadItems } from "@/lib/compliance";
import {
  activeTenancyForProperty,
  daysUntil,
  getProperty,
  outstandingAmount,
  readDB,
} from "@/lib/db";
import { locales } from "@/lib/i18n";
import { paymentStatus } from "@/lib/rent";
import { checkDepositCompliance, computeTaxYearSummary, currentUkTaxYearStart } from "@/lib/uk";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const lang = new URL(req.url).searchParams.get("lang") === "zh" ? "zh" : "en";
  const t = locales[lang];

  const activeTenancies = db.tenancies.filter((x) => x.status === "active");
  const monthlyRent = activeTenancies.reduce(
    (s, x) => s + (x.rentFrequency === "monthly" ? x.rentAmount : (x.rentAmount * 52) / 12),
    0
  );

  const allPayments = db.rentPayments.map((p) => {
    const tenancy = db.tenancies.find((x) => x.id === p.tenancyId);
    const prop = tenancy ? getProperty(db, tenancy.propertyId) : undefined;
    return {
      ...p,
      status: paymentStatus(p),
      outstanding: outstandingAmount(p),
      propertyId: prop?.id,
      propertyName: prop?.name ?? "—",
    };
  });

  const overdue = allPayments.filter((x) => x.status === "overdue" || x.status === "partial");
  const overdueAmount = overdue.reduce((s, x) => s + x.outstanding, 0);
  const dueSoon = allPayments.filter((x) => {
    if (x.paidDate) return false;
    const d = daysUntil(x.dueDate);
    return d >= 0 && d <= 30;
  });

  const expiringDocs = db.documents
    .filter((d) => d.expiryDate && daysUntil(d.expiryDate) <= 60)
    .sort((a, b) => (a.expiryDate ?? "").localeCompare(b.expiryDate ?? ""))
    .map((d) => ({
      ...d,
      propertyName: getProperty(db, d.propertyId)?.name ?? "—",
      daysUntilExpiry: daysUntil(d.expiryDate!),
    }));

  const complianceIssues = db.properties
    .map((p) => {
      const items = complianceFor(db, p, activeTenancyForProperty(db, p.id), t);
      return { propertyId: p.id, propertyName: p.name, badCount: countBadItems(items), items };
    })
    .filter((x) => x.badCount > 0);

  const openMaintenance = db.maintenanceTickets
    .filter((m) => m.status !== "resolved")
    .sort((a, b) => b.reportedDate.localeCompare(a.reportedDate))
    .map((m) => ({ ...m, propertyName: getProperty(db, m.propertyId)?.name ?? "—" }));

  const depositWarnings = activeTenancies
    .map((ten) => ({ ten, check: checkDepositCompliance(ten) }))
    .filter(({ check }) => check.holdingDepositExceedsCap || check.securityDepositExceedsCap || check.protectionOverdue)
    .map(({ ten, check }) => ({
      tenancyId: ten.id,
      propertyName: getProperty(db, ten.propertyId)?.name ?? "—",
      ...check,
    }));

  const taxSummary = computeTaxYearSummary(db, currentUkTaxYearStart());

  return apiJson({
    stats: {
      totalProperties: db.properties.length,
      totalTenants: db.tenants.length,
      activeTenancies: activeTenancies.length,
      monthlyRent: Number(monthlyRent.toFixed(2)),
      overdueCount: overdue.length,
      overdueAmount: Number(overdueAmount.toFixed(2)),
      expiringDocsCount: expiringDocs.length,
      complianceIssuesCount: complianceIssues.reduce((s, x) => s + x.badCount, 0),
      openMaintenanceCount: openMaintenance.length,
      depositWarningsCount: depositWarnings.length,
      taxYearNetProfit: taxSummary.netTaxableProfit,
    },
    overdueRent: overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 15),
    dueSoonRent: dueSoon.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 15),
    expiringDocs: expiringDocs.slice(0, 15),
    complianceIssues,
    openMaintenance: openMaintenance.slice(0, 10),
    depositWarnings,
    taxSummary,
  });
}
