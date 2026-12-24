import type { DB, DocumentRec, DocType, Property, Tenancy } from "./types";
import { daysUntil } from "./db";
import type { Dict } from "./i18n";

export type ComplianceStatus = "ok" | "expiring" | "expired" | "missing" | "na";

export interface ComplianceItem {
  key: string;
  label: string;
  status: ComplianceStatus;
  detail?: string;
}

const EXPIRY_WARN_DAYS = 60;

function latestDoc(
  docs: DocumentRec[],
  type: DocType,
  tenancyId?: string,
  strictTenancy = false
): DocumentRec | undefined {
  const cands = docs.filter(
    (d) =>
      d.type === type &&
      (tenancyId === undefined || d.tenancyId === tenancyId || (!strictTenancy && d.tenancyId === undefined))
  );
  return cands.sort((a, b) => (b.expiryDate ?? b.issueDate ?? "").localeCompare(a.expiryDate ?? a.issueDate ?? ""))[0];
}

function docStatus(doc: DocumentRec | undefined): { status: ComplianceStatus; detail?: string } {
  if (!doc) return { status: "missing" };
  if (doc.expiryDate) {
    const d = daysUntil(doc.expiryDate);
    if (d < 0) return { status: "expired", detail: doc.expiryDate };
    if (d <= EXPIRY_WARN_DAYS) return { status: "expiring", detail: doc.expiryDate };
    return { status: "ok", detail: doc.expiryDate };
  }
  return { status: "ok", detail: doc.issueDate };
}

export function complianceFor(db: DB, property: Property, tenancy: Tenancy | undefined, t: Dict): ComplianceItem[] {
  const docs = db.documents.filter((d) => d.propertyId === property.id);
  const items: ComplianceItem[] = [];
  const tid = tenancy?.id;
  const c = t.compliance;

  // Gas safety — only if the property has gas
  if (property.hasGas) {
    items.push({ key: "gas", label: c.gasSafety, ...docStatus(latestDoc(docs, "gas_safety")) });
  }

  // EPC + EICR — always required for letting in England
  items.push({ key: "epc", label: c.epc, ...docStatus(latestDoc(docs, "epc")) });
  items.push({ key: "eicr", label: c.eicr, ...docStatus(latestDoc(docs, "eicr")) });

  // Tenancy-start items — only when there is a tenancy
  if (tenancy) {
    const hasDeposit = (tenancy.depositAmount ?? 0) > 0;
    const isProtected = Boolean(tenancy.depositProtectedDate) && tenancy.depositScheme !== "none";
    items.push({
      key: "deposit",
      label: c.deposit,
      status: !hasDeposit ? "na" : isProtected ? "ok" : "missing",
      detail: !hasDeposit ? undefined : isProtected ? tenancy.depositProtectedDate : undefined,
    });
    items.push({
      key: "depositInfo",
      label: c.depositInfo,
      status: !hasDeposit ? "na" : docStatus(latestDoc(docs, "deposit_prescribed_info", tid, true)).status,
    });
    items.push({
      key: "howToRent",
      label: c.howToRent,
      status: tenancy.howToRentGiven ? "ok" : "missing",
    });
    items.push({
      key: "rightToRent",
      label: c.rightToRent,
      status: tenancy.rightToRentChecked ? "ok" : "missing",
    });
    items.push({ key: "alarms", label: c.alarms, ...docStatus(latestDoc(docs, "alarm_test", tid)) });
  }

  // Licence — only if required
  if (property.licenceRequired) {
    items.push({ key: "licence", label: c.licence, ...docStatus(latestDoc(docs, "licence")) });
  }

  // Recommended but not strictly statutory
  items.push({ key: "insurance", label: c.insurance, ...docStatus(latestDoc(docs, "insurance")) });
  items.push({ key: "legionella", label: c.legionella, ...docStatus(latestDoc(docs, "legionella")) });

  return items;
}

export function countBadItems(items: ComplianceItem[]): number {
  return items.filter((i) => i.status === "missing" || i.status === "expired" || i.status === "expiring").length;
}
