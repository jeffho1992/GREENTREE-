import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  activeTenancyForProperty,
  daysUntil,
  fmtGBP,
  formatAddress,
  getProperty,
  getTenant,
  outstandingAmount,
  paymentsForTenancy,
  today,
} from "./db";
import { complianceFor, countBadItems } from "./compliance";
import { locales } from "./i18n";
import { checkDepositCompliance, checkNoticeReadiness, computeTaxYearSummary } from "./uk";
import { buildDataReport, buildFinanceReport } from "./analytics";
import { effectiveRentForDate, paymentStatus } from "./rent";
import type { DB } from "./types";

const GREEN = rgb(0.086, 0.396, 0.204); // #166534
const GREEN_LIGHT = rgb(0.941, 0.992, 0.957);
const DARK = rgb(0.11, 0.12, 0.13);
const MUTED = rgb(0.42, 0.45, 0.49);
const BORDER = rgb(0.85, 0.87, 0.89);
const RED = rgb(0.75, 0.15, 0.15);
const AMBER = rgb(0.72, 0.45, 0.04);
const WHITE = rgb(1, 1, 1);

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 44;
const CONTENT_W = PAGE_W - MARGIN * 2;

/**
 * Standard Helvetica in pdf-lib uses WinAnsi encoding (Latin-1 + £).
 * Strip/replace unsupported characters so PDF generation never throws on CJK/emoji text.
 */
export function pdfSafeText(input: string | undefined | null): string {
  if (!input) return "";
  return String(input)
    .replace(/\r\n/g, "\n")
    .replace(/[—–]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, " ");
}

function wrapLines(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safe = pdfSafeText(text);
  const paragraphs = safe.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${cur} ${words[i]}`;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) {
        cur = next;
      } else {
        lines.push(cur);
        cur = words[i];
      }
    }
    lines.push(cur);
  }
  return lines;
}

class PdfWriter {
  doc!: PDFDocument;
  font!: PDFFont;
  bold!: PDFFont;
  page!: PDFPage;
  y = PAGE_H - MARGIN;
  pages: PDFPage[] = [];

  async init(title: string) {
    this.doc = await PDFDocument.create();
    this.doc.setTitle(pdfSafeText(title));
    this.doc.setCreator("GreenTree Property Management System");
    this.font = await this.doc.embedFont(StandardFonts.Helvetica);
    this.bold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.pages.push(this.page);
    this.y = PAGE_H - MARGIN;
  }

  ensureSpace(needed: number) {
    if (this.y - needed < MARGIN + 24) {
      this.newPage();
    }
  }

  drawBanner(title: string, subtitle?: string) {
    const h = subtitle ? 58 : 44;
    this.page.drawRectangle({ x: 0, y: PAGE_H - h, width: PAGE_W, height: h, color: GREEN });
    this.page.drawText(pdfSafeText(title), {
      x: MARGIN,
      y: PAGE_H - 28,
      size: 16,
      font: this.bold,
      color: WHITE,
    });
    if (subtitle) {
      this.page.drawText(pdfSafeText(subtitle), {
        x: MARGIN,
        y: PAGE_H - 46,
        size: 9.5,
        font: this.font,
        color: rgb(0.86, 0.96, 0.89),
      });
    }
    this.y = PAGE_H - h - 22;
  }

  sectionHeading(text: string) {
    this.ensureSpace(28);
    this.y -= 6;
    this.page.drawRectangle({ x: MARGIN, y: this.y - 4, width: CONTENT_W, height: 20, color: GREEN_LIGHT });
    this.page.drawText(pdfSafeText(text), {
      x: MARGIN + 8,
      y: this.y + 1,
      size: 10.5,
      font: this.bold,
      color: GREEN,
    });
    this.y -= 20;
  }

  paragraph(text: string, opts?: { size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; indent?: number }) {
    const size = opts?.size ?? 9.5;
    const font = opts?.bold ? this.bold : this.font;
    const color = opts?.color ?? DARK;
    const indent = opts?.indent ?? 0;
    const lines = wrapLines(text, font, size, CONTENT_W - indent);
    const lineH = size + 4;
    for (const line of lines) {
      this.ensureSpace(lineH);
      if (line) {
        this.page.drawText(line, { x: MARGIN + indent, y: this.y, size, font, color });
      }
      this.y -= lineH;
    }
    this.y -= 3;
  }

  keyValueRows(rows: Array<[string, string]>) {
    const labelW = 165;
    const valueW = CONTENT_W - labelW;
    for (const [k, v] of rows) {
      const valLines = wrapLines(v || "-", this.font, 9.5, valueW);
      const rowH = Math.max(16, valLines.length * 13 + 4);
      this.ensureSpace(rowH);
      this.page.drawText(pdfSafeText(k), { x: MARGIN, y: this.y, size: 9.5, font: this.bold, color: MUTED });
      let vy = this.y;
      for (const line of valLines) {
        this.page.drawText(line, { x: MARGIN + labelW, y: vy, size: 9.5, font: this.font, color: DARK });
        vy -= 13;
      }
      this.page.drawLine({
        start: { x: MARGIN, y: this.y - rowH + 6 },
        end: { x: PAGE_W - MARGIN, y: this.y - rowH + 6 },
        thickness: 0.4,
        color: BORDER,
      });
      this.y -= rowH;
    }
    this.y -= 6;
  }

  addFooters(label: string) {
    const total = this.pages.length;
    const gen = today();
    this.pages.forEach((p, idx) => {
      p.drawLine({
        start: { x: MARGIN, y: MARGIN - 8 },
        end: { x: PAGE_W - MARGIN, y: MARGIN - 8 },
        thickness: 0.5,
        color: BORDER,
      });
      p.drawText(pdfSafeText(`${label} | Generated ${gen}`), {
        x: MARGIN,
        y: MARGIN - 20,
        size: 8,
        font: this.font,
        color: MUTED,
      });
      const pageNum = `Page ${idx + 1} of ${total}`;
      const w = this.font.widthOfTextAtSize(pageNum, 8);
      p.drawText(pageNum, {
        x: PAGE_W - MARGIN - w,
        y: MARGIN - 20,
        size: 8,
        font: this.font,
        color: MUTED,
      });
    });
  }

  async save(): Promise<Uint8Array> {
    return this.doc.save();
  }
}

export async function generateTenancyAgreementPdf(db: DB, tenancyId: string): Promise<Uint8Array> {
  const tenancy = db.tenancies.find((t) => t.id === tenancyId);
  if (!tenancy) throw new Error("Tenancy not found");
  const property = getProperty(db, tenancy.propertyId);
  if (!property) throw new Error("Property not found");
  const tenants = tenancy.tenantIds.map((id) => getTenant(db, id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const landlord = db.settings.landlord;

  const w = new PdfWriter();
  await w.init(`Tenancy Agreement - ${property.name}`);
  w.drawBanner(
    "ASSURED SHORTHOLD TENANCY AGREEMENT",
    "England & Wales (Housing Act 1988, as amended) | GreenTree Property Management"
  );

  w.paragraph(
    `THIS AGREEMENT is made on ${today()} between the Landlord and the Tenant(s) named below for the letting of the Property on an Assured Shorthold Tenancy basis.`,
    { size: 9.5, color: MUTED }
  );

  w.sectionHeading("1. PARTIES");
  const tenantSummary =
    tenants.length > 0
      ? tenants.map((t) => [t.name, t.email, t.phone].filter(Boolean).join(" | ")).join("\n")
      : "(Tenant details to be inserted)";
  w.keyValueRows([
    ["Landlord", [landlord.name, landlord.company].filter(Boolean).join(" / ") || "GreenTree Properties"],
    ["Landlord Address", landlord.address || "(Insert landlord service address under Section 48 LTA 1987)"],
    ["Landlord Contact", [landlord.email, landlord.phone].filter(Boolean).join(" | ") || "-"],
    ["Tenant(s)", tenantSummary],
  ]);

  w.sectionHeading("2. THE PROPERTY");
  w.keyValueRows([
    ["Property Name", property.name],
    ["Full Address", formatAddress(property)],
    ["Type & Bedrooms", `${property.propertyType.toUpperCase()} - ${property.bedrooms} bedroom(s)`],
    ["Gas Supply", property.hasGas ? "Yes (Annual CP12 Gas Safety Certificate required)" : "No"],
  ]);

  w.sectionHeading("3. TERM & RENT");
  const freqLabel = tenancy.rentFrequency === "monthly" ? "per calendar month" : "per week";
  w.keyValueRows([
    ["Start Date", tenancy.startDate],
    ["End Date (Fixed Term)", tenancy.isPeriodic ? "Periodic tenancy (rolling)" : tenancy.endDate || "Periodic tenancy (rolling from start date)"],
    ["Rent Amount", `${fmtGBP(tenancy.rentAmount)} ${freqLabel}, payable in advance`],
    ["Bills Included", tenancy.billsIncluded ? "Yes - utilities/bills included as agreed" : "No - tenant responsible for utilities & council tax"],
    ["Pets Policy", tenancy.petsAllowed ? "Permitted (subject to reasonable care)" : "Not permitted without prior written landlord consent"],
    ...(tenancy.breakClauseMonths
      ? [["Break Clause", `Mutual break clause exercisable after ${tenancy.breakClauseMonths} months with 2 months' written notice`] as [string, string]]
      : []),
    ["Payment Details", landlord.bankDetails || "Bank transfer / Standing Order as agreed with Landlord"],
  ]);

  w.sectionHeading("4. SECURITY DEPOSIT");
  const hasDeposit = (tenancy.depositAmount ?? 0) > 0 && tenancy.depositScheme !== "none";
  const depCap = checkDepositCompliance(tenancy);
  w.keyValueRows([
    ...(tenancy.holdingDepositAmount
      ? [["Holding Deposit", `${fmtGBP(tenancy.holdingDepositAmount)} (1-week statutory cap: ${fmtGBP(depCap.holdingDepositCap)})`] as [string, string]]
      : []),
    ["Deposit Amount", hasDeposit ? `${fmtGBP(tenancy.depositAmount!)} (${depCap.securityDepositWeeks}-week cap: ${fmtGBP(depCap.securityDepositCap)})` : "No deposit taken"],
    ["Approved Scheme", hasDeposit ? tenancy.depositScheme : "N/A"],
    ["Date Protected", tenancy.depositProtectedDate || (hasDeposit ? `Within 30 days of receipt (by ${depCap.protectionDeadline})` : "N/A")],
  ]);

  w.sectionHeading("5. STATUTORY COMPLIANCE AT TENANCY START");
  w.keyValueRows([
    ["'How to Rent' Guide Given", tenancy.howToRentGiven ? "Yes - confirmed" : "Pending"],
    ["Right to Rent Checked", tenancy.rightToRentChecked ? "Yes - confirmed" : "Pending"],
    ["Certificates", "Gas Safety (CP12 if applicable), valid EPC (min E), valid EICR (5-year), Smoke & CO Alarms"],
  ]);

  w.sectionHeading("6. KEY TENANCY TERMS & OBLIGATIONS");
  const clauses = [
    "6.1 Rent & Utilities: The Tenant agrees to pay the Rent in full and on time without deduction or set-off, and to pay all utility bills, council tax, and broadband/TV licence charges for the Property during the Term unless otherwise stated.",
    "6.2 Deposit Protection: Any security deposit will be protected in the government-approved Tenancy Deposit Scheme named in Section 4 within 30 days of receipt, and Prescribed Information will be served on the Tenant.",
    "6.3 Tenant Obligations: The Tenant shall use the Property as a private residential dwelling only, keep the interior clean and in good tenantable condition, report disrepair promptly, not sublet or assign without prior written consent, and not cause nuisance or anti-social behaviour.",
    "6.4 Landlord Obligations: The Landlord shall keep in repair the structure, exterior, and installations for water, gas, electricity, sanitation, and space/water heating (Section 11 Landlord and Tenant Act 1985), and permit quiet enjoyment of the Property.",
    "6.5 Access for Inspections & Repairs: The Landlord or authorised contractors may enter the Property upon giving at least 24 hours' written notice (except in an emergency) at reasonable times for inspection, statutory safety checks, or repairs.",
    "6.6 Ending the Tenancy: At the end of the Term the Tenant shall vacate the Property, remove all personal belongings, return all keys, and leave the Property in the same clean condition as at check-in (fair wear and tear excepted). Statutory notice periods apply under English housing law.",
  ];
  for (const clause of clauses) {
    w.paragraph(clause, { size: 9 });
  }

  const specialText = [tenancy.customClauses, tenancy.notes].filter(Boolean).join("\n\n");
  if (specialText) {
    w.sectionHeading("7. SPECIAL CONDITIONS / CUSTOM CLAUSES");
    w.paragraph(specialText, { size: 9 });
  }

  w.sectionHeading(specialText ? "8. SIGNATURES" : "7. SIGNATURES");
  if (tenancy.landlordSignedDate || tenancy.tenantSignedDate) {
    w.keyValueRows([
      ["Landlord Signed Date", tenancy.landlordSignedDate || "Pending"],
      ["Tenant Signed Date", tenancy.tenantSignedDate || "Pending"],
    ]);
  }
  w.paragraph("By signing below, the Landlord and Tenant(s) agree to be bound by the terms of this Agreement.", {
    size: 9,
    color: MUTED,
  });

  const signers: Array<{ role: string; name: string }> = [
    { role: "Landlord", name: landlord.name || "Landlord" },
    ...(tenants.length > 0
      ? tenants.map((t, idx) => ({ role: `Tenant ${idx + 1}`, name: t.name }))
      : [{ role: "Tenant 1", name: "" }]),
  ];

  for (const signer of signers) {
    w.ensureSpace(48);
    w.page.drawText(pdfSafeText(`${signer.role}: ${signer.name}`), {
      x: MARGIN,
      y: w.y,
      size: 9.5,
      font: w.bold,
      color: DARK,
    });
    w.y -= 24;
    w.page.drawLine({ start: { x: MARGIN, y: w.y }, end: { x: MARGIN + 260, y: w.y }, thickness: 0.7, color: DARK });
    w.page.drawLine({
      start: { x: MARGIN + 300, y: w.y },
      end: { x: PAGE_W - MARGIN, y: w.y },
      thickness: 0.7,
      color: DARK,
    });
    w.y -= 11;
    w.page.drawText("Signature", { x: MARGIN, y: w.y, size: 8, font: w.font, color: MUTED });
    w.page.drawText("Date", { x: MARGIN + 300, y: w.y, size: 8, font: w.font, color: MUTED });
    w.y -= 18;
  }

  w.addFooters("GreenTree PMS - Assured Shorthold Tenancy Agreement Template");
  return w.save();
}

export async function generateRentStatementPdf(
  db: DB,
  tenancyId: string,
  opts?: { from?: string; to?: string }
): Promise<Uint8Array> {
  const tenancy = db.tenancies.find((t) => t.id === tenancyId);
  if (!tenancy) throw new Error("Tenancy not found");
  const property = getProperty(db, tenancy.propertyId);
  if (!property) throw new Error("Property not found");
  const tenants = tenancy.tenantIds.map((id) => getTenant(db, id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const landlord = db.settings.landlord;

  let payments = paymentsForTenancy(db, tenancyId);
  if (opts?.from) payments = payments.filter((p) => p.dueDate >= opts.from!);
  if (opts?.to) payments = payments.filter((p) => p.dueDate <= opts.to!);

  const totalBilled = payments.reduce((s, p) => s + p.amount, 0);
  const totalPaid = payments.reduce((s, p) => s + (p.paidDate ? (p.paidAmount ?? p.amount) : 0), 0);
  const balanceDue = Math.max(0, Number((totalBilled - totalPaid).toFixed(2)));
  const overdueTotal = payments
    .filter((p) => {
      const st = paymentStatus(p);
      return st === "overdue" || st === "partial";
    })
    .reduce((s, p) => s + outstandingAmount(p), 0);

  const w = new PdfWriter();
  await w.init(`Rent Statement - ${property.name}`);
  const periodText =
    opts?.from || opts?.to
      ? `Period: ${opts?.from ?? "Start"} to ${opts?.to ?? "Present"}`
      : `Full Tenancy Statement (from ${tenancy.startDate})`;
  w.drawBanner("RENT STATEMENT", `${periodText} | Issued ${today()}`);

  w.keyValueRows([
    ["Landlord", [landlord.name, landlord.company].filter(Boolean).join(" / ") || "GreenTree Properties"],
    ["Property", `${property.name} - ${formatAddress(property)}`],
    ["Tenant(s)", tenants.map((t) => t.name).join(", ") || "-"],
    ["Contract Rent", `${fmtGBP(tenancy.rentAmount)} / ${tenancy.rentFrequency}`],
  ]);

  // Summary KPI boxes
  w.ensureSpace(58);
  const boxW = (CONTENT_W - 20) / 3;
  const boxes = [
    { label: "Total Billed", value: fmtGBP(totalBilled), color: DARK },
    { label: "Total Paid", value: fmtGBP(totalPaid), color: GREEN },
    {
      label: overdueTotal > 0 ? "Overdue / Arrears" : "Balance Remaining",
      value: fmtGBP(overdueTotal > 0 ? overdueTotal : balanceDue),
      color: overdueTotal > 0 ? RED : GREEN,
    },
  ];
  boxes.forEach((b, idx) => {
    const x = MARGIN + idx * (boxW + 10);
    w.page.drawRectangle({
      x,
      y: w.y - 44,
      width: boxW,
      height: 44,
      color: GREEN_LIGHT,
      borderColor: BORDER,
      borderWidth: 0.7,
    });
    w.page.drawText(b.label, { x: x + 10, y: w.y - 16, size: 8.5, font: w.font, color: MUTED });
    w.page.drawText(pdfSafeText(b.value), { x: x + 10, y: w.y - 34, size: 13, font: w.bold, color: b.color });
  });
  w.y -= 62;

  w.sectionHeading("ITEMIZED RENT LEDGER");

  // Table header
  const cols = [
    { label: "Due Date", x: MARGIN, w: 68 },
    { label: "Billed", x: MARGIN + 70, w: 65 },
    { label: "Paid Date", x: MARGIN + 138, w: 68 },
    { label: "Paid", x: MARGIN + 208, w: 65 },
    { label: "Method", x: MARGIN + 276, w: 72 },
    { label: "Balance", x: MARGIN + 352, w: 72 },
    { label: "Status", x: MARGIN + 428, w: 78 },
  ];

  const drawHeader = () => {
    w.ensureSpace(22);
    w.page.drawRectangle({ x: MARGIN, y: w.y - 5, width: CONTENT_W, height: 18, color: rgb(0.95, 0.96, 0.96) });
    for (const c of cols) {
      w.page.drawText(c.label, { x: c.x + 2, y: w.y, size: 8.5, font: w.bold, color: MUTED });
    }
    w.y -= 18;
  };

  drawHeader();

  let runningBalance = 0;
  for (const p of payments) {
    if (w.y < MARGIN + 36) {
      w.newPage();
      drawHeader();
    }
    const st = paymentStatus(p);
    const paid = p.paidDate ? (p.paidAmount ?? p.amount) : 0;
    runningBalance = Number((runningBalance + p.amount - paid).toFixed(2));
    const statusColor = st === "paid" ? GREEN : st === "overdue" ? RED : st === "partial" ? AMBER : MUTED;

    const cells = [
      p.dueDate,
      fmtGBP(p.amount),
      p.paidDate ?? "-",
      p.paidDate ? fmtGBP(paid) : "-",
      p.method ?? "-",
      fmtGBP(Math.max(0, runningBalance)),
      st.toUpperCase(),
    ];
    cells.forEach((txt, i) => {
      w.page.drawText(pdfSafeText(txt), {
        x: cols[i].x + 2,
        y: w.y,
        size: 8.5,
        font: i === 6 ? w.bold : w.font,
        color: i === 6 ? statusColor : DARK,
      });
    });
    w.page.drawLine({
      start: { x: MARGIN, y: w.y - 5 },
      end: { x: PAGE_W - MARGIN, y: w.y - 5 },
      thickness: 0.35,
      color: BORDER,
    });
    w.y -= 16;
  }

  if (landlord.bankDetails) {
    w.y -= 10;
    w.sectionHeading("PAYMENT INSTRUCTIONS");
    w.paragraph(landlord.bankDetails, { size: 9 });
  }

  w.addFooters("GreenTree PMS - Rent Statement");
  return w.save();
}

export async function generatePortfolioSummaryPdf(db: DB): Promise<Uint8Array> {
  const w = new PdfWriter();
  await w.init("Portfolio & Compliance Summary");
  w.drawBanner(
    "PORTFOLIO & COMPLIANCE SUMMARY",
    `${db.settings.landlord.name || "GreenTree Properties"} | Snapshot ${today()}`
  );

  const activeTenancies = db.tenancies.filter((t) => t.status === "active");
  const monthlyRoll = activeTenancies.reduce(
    (s, t) => s + (t.rentFrequency === "monthly" ? t.rentAmount : (t.rentAmount * 52) / 12),
    0
  );
  const overdueTotal = db.rentPayments
    .filter((p) => {
      const st = paymentStatus(p);
      return st === "overdue" || st === "partial";
    })
    .reduce((s, p) => s + outstandingAmount(p), 0);

  w.keyValueRows([
    ["Total Properties", String(db.properties.length)],
    ["Active Tenancies", String(activeTenancies.length)],
    ["Monthly Rent Roll (Active)", fmtGBP(monthlyRoll)],
    ["Total Overdue / Arrears", fmtGBP(overdueTotal)],
  ]);

  w.sectionHeading("PROPERTIES & UK COMPLIANCE STATUS");
  for (const prop of db.properties) {
    const active = activeTenancyForProperty(db, prop.id);
    const items = complianceFor(db, prop, active, locales.en);
    const bad = countBadItems(items);
    const rentStr = active ? `${fmtGBP(active.rentAmount)}/${active.rentFrequency}` : "Vacant";
    const statusStr = bad === 0 ? "COMPLIANT" : `${bad} issue(s)`;
    w.ensureSpace(26);
    w.paragraph(`${prop.name} (${formatAddress(prop)})`, { bold: true, size: 9.5 });
    w.paragraph(`Rent: ${rentStr} | Compliance: ${statusStr}`, {
      size: 8.8,
      color: bad === 0 ? GREEN : RED,
      indent: 10,
    });
  }

  const expiring = db.documents
    .filter((d) => d.expiryDate && daysUntil(d.expiryDate) <= 60)
    .sort((a, b) => (a.expiryDate ?? "").localeCompare(b.expiryDate ?? ""));

  w.sectionHeading("EXPIRING / EXPIRED CERTIFICATES (NEXT 60 DAYS)");
  if (expiring.length === 0) {
    w.paragraph("No compliance documents expiring within 60 days.", { color: GREEN });
  } else {
    for (const d of expiring) {
      const prop = getProperty(db, d.propertyId);
      const days = daysUntil(d.expiryDate!);
      w.paragraph(
        `${prop?.name ?? "Unknown"} - ${d.name} (${locales.en.doc.types[d.type]}) | Expires ${d.expiryDate} (${days < 0 ? `${Math.abs(days)}d OVERDUE` : `${days}d left`})`,
        { size: 8.8, color: days < 0 ? RED : AMBER }
      );
    }
  }

  w.addFooters("GreenTree PMS - Portfolio & Compliance Report");
  return w.save();
}

export async function generateSection13NoticePdf(
  db: DB,
  tenancyId: string,
  newRent: number,
  effectiveDate: string
): Promise<Uint8Array> {
  const tenancy = db.tenancies.find((t) => t.id === tenancyId);
  if (!tenancy) throw new Error("Tenancy not found");
  const property = getProperty(db, tenancy.propertyId);
  if (!property) throw new Error("Property not found");
  const tenants = tenancy.tenantIds.map((id) => getTenant(db, id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const landlord = db.settings.landlord;
  const readiness = checkNoticeReadiness(db, property, tenancy);

  const w = new PdfWriter();
  await w.init(`Section 13 Rent Increase Notice - ${property.name}`);
  w.drawBanner(
    "NOTICE PROPOSING A NEW RENT (SECTION 13 / FORM 4A)",
    "Housing Act 1988, Section 13(2) (England) | GreenTree Property Management"
  );

  w.sectionHeading("1. PARTIES & PREMISES");
  w.keyValueRows([
    ["To Tenant(s)", tenants.map((t) => t.name).join(", ") || "-"],
    ["Property Address", formatAddress(property)],
    ["From Landlord", [landlord.name, landlord.company].filter(Boolean).join(" / ") || "GreenTree Properties"],
    ["Landlord Address", landlord.address || "-"],
    ["Date of Notice", today()],
  ]);

  w.sectionHeading("2. PROPOSED NEW RENT");
  const freqLabel = tenancy.rentFrequency === "monthly" ? "per calendar month" : "per week";
  const currentRent = effectiveRentForDate(tenancy, today());
  const diff = newRent - currentRent;
  const pct = currentRent > 0 ? ((diff / currentRent) * 100).toFixed(1) : "0.0";
  w.keyValueRows([
    ["Current Rent", `${fmtGBP(currentRent)} ${freqLabel}`],
    ["Proposed New Rent", `${fmtGBP(newRent)} ${freqLabel} (${diff >= 0 ? "+" : ""}${fmtGBP(diff)} / ${pct}%)`],
    ["Effective Start Date", effectiveDate],
    ["Tenancy Start Date", tenancy.startDate],
  ]);

  w.sectionHeading("3. STATUTORY NOTES FOR TENANT");
  w.paragraph(
    "1. This notice proposes a new rent under Section 13(2) of the Housing Act 1988 (England, Form 4A). At least two months' notice must be given, and the starting date must fall on the beginning of a new rent period.",
    { size: 9 }
  );
  w.paragraph(
    "2. If you accept the proposed new rent, you should pay the new amount from the effective date shown above. If you do not agree, you may refer this notice to the First-tier Tribunal (Property Chamber) before the effective date.",
    { size: 9 }
  );

  w.sectionHeading("4. LANDLORD COMPLIANCE PRE-CHECK");
  if (readiness.ready) {
    w.paragraph("All statutory compliance checks (Gas/EPC/EICR/Deposit/How to Rent/Right to Rent) are satisfied.", {
      size: 9,
      color: GREEN,
    });
  } else {
    w.paragraph("Warning — outstanding compliance items detected on record:", { size: 9, color: RED, bold: true });
    for (const b of readiness.blockers) {
      w.paragraph(`- ${b.label}: ${b.reason}`, { size: 8.8, color: RED, indent: 8 });
    }
  }

  w.addFooters("GreenTree PMS - Section 13 Rent Increase Notice");
  return w.save();
}

export async function generateTaxSummaryPdf(db: DB, taxYearStart: number): Promise<Uint8Array> {
  const summary = computeTaxYearSummary(db, taxYearStart);
  const w = new PdfWriter();
  await w.init(`UK Tax Year Summary ${summary.label}`);
  w.drawBanner(
    `UK PROPERTY INCOME & TAX SUMMARY (${summary.label})`,
    `Tax Period: ${summary.from} to ${summary.to} (6 April - 5 April) | HMRC Self Assessment Helper`
  );

  w.sectionHeading("1. PORTFOLIO FINANCIAL SUMMARY");
  w.keyValueRows([
    ["Landlord / Entity", [db.settings.landlord.name, db.settings.landlord.company].filter(Boolean).join(" / ") || "GreenTree Properties"],
    ["UK Tax Year", `${summary.label} (${summary.from} to ${summary.to})`],
    ["Gross Rental Income Collected", fmtGBP(summary.totalRentCollected)],
    ["Total Property Expenses", fmtGBP(summary.totalExpenses)],
    ["Allowable Deductible Expenses", fmtGBP(summary.totalAllowableExpenses)],
    ["Estimated Net Taxable Profit", fmtGBP(summary.netTaxableProfit)],
  ]);

  w.sectionHeading("2. EXPENSES BY HMRC CATEGORY");
  const catRows: [string, string][] = Object.entries(summary.byCategory)
    .filter(([, amt]) => amt > 0)
    .map(([cat, amt]) => [cat.replace(/_/g, " ").toUpperCase(), fmtGBP(amt)]);
  if (catRows.length === 0) {
    w.paragraph("No expenses recorded in this tax year.", { color: MUTED });
  } else {
    w.keyValueRows(catRows);
  }

  w.sectionHeading("3. PER-PROPERTY P&L AND YIELD");
  if (summary.byProperty.length === 0) {
    w.paragraph("No properties on record.", { color: MUTED });
  } else {
    for (const p of summary.byProperty) {
      w.ensureSpace(26);
      const yieldText =
        p.grossYieldPct !== null && p.netYieldPct !== null
          ? ` | Gross Yield: ${p.grossYieldPct}% | Net Yield: ${p.netYieldPct}%`
          : "";
      w.paragraph(p.propertyName, { bold: true, size: 9.5 });
      w.paragraph(
        `Income: ${fmtGBP(p.rentCollected)} | Expenses: ${fmtGBP(p.expensesTotal)} | Net: ${fmtGBP(p.netProfit)}${yieldText}`,
        { size: 8.8, color: p.netProfit >= 0 ? GREEN : RED, indent: 10 }
      );
    }
  }

  w.addFooters(`GreenTree PMS - UK Tax Summary ${summary.label}`);
  return w.save();
}

export function generateTaxSummaryCsv(db: DB, taxYearStart: number): string {
  const summary = computeTaxYearSummary(db, taxYearStart);
  const esc = (v: string | number | boolean | undefined, isNumeric = false) => {
    let s = String(v ?? "");
    if (!isNumeric && /^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines: string[] = [
    ["Type", "Date", "Property", "Category", "Description", "Amount_GBP", "Allowable_For_Tax", "Reference"].join(","),
  ];
  const tenancyToProp = new Map(db.tenancies.map((t) => [t.id, t.propertyId]));
  for (const p of db.rentPayments) {
    if (!p.paidDate || p.paidDate < summary.from || p.paidDate > summary.to) continue;
    const pid = tenancyToProp.get(p.tenancyId);
    const prop = pid ? getProperty(db, pid)?.name ?? "" : "";
    lines.push(
      [
        esc("RENT_INCOME"),
        esc(p.paidDate),
        esc(prop),
        esc("rent"),
        esc(`Rent due ${p.dueDate}`),
        esc((p.paidAmount ?? p.amount).toFixed(2), true),
        esc("N/A"),
        esc(p.method ?? ""),
      ].join(",")
    );
  }
  for (const e of db.expenses) {
    if (e.date < summary.from || e.date > summary.to) continue;
    const prop = getProperty(db, e.propertyId)?.name ?? "";
    lines.push(
      [
        esc("EXPENSE"),
        esc(e.date),
        esc(prop),
        esc(e.category),
        esc(e.description),
        esc((-Math.abs(e.amount)).toFixed(2), true),
        esc(e.allowableForTax ? "YES" : "NO"),
        esc(e.receiptRef ?? e.vendor ?? ""),
      ].join(",")
    );
  }
  return lines.join("\n") + "\n";
}

export async function generateInspectionReportPdf(db: DB, inspectionId: string): Promise<Uint8Array> {
  const insp = db.inspections.find((i) => i.id === inspectionId);
  if (!insp) throw new Error("Inspection not found");
  const prop = getProperty(db, insp.propertyId);
  const w = new PdfWriter();
  await w.init(`Inspection Report - ${prop?.name ?? insp.propertyId}`);
  w.drawBanner(
    `PROPERTY ${insp.type.replace("_", "-").toUpperCase()} INVENTORY & INSPECTION`,
    `${prop ? `${prop.name} (${formatAddress(prop)})` : insp.propertyId} | Date: ${insp.date}`
  );

  w.sectionHeading("1. INSPECTION DETAILS & METER READINGS");
  w.keyValueRows([
    ["Inspection Type", insp.type.replace("_", " ").toUpperCase()],
    ["Date", insp.date],
    ["Inspector", insp.inspector || db.settings.landlord.name || "-"],
    ["Gas Meter", insp.gasMeter || "-"],
    ["Electric Meter", insp.electricMeter || "-"],
    ["Water Meter", insp.waterMeter || "-"],
    ["Keys Handed Over", insp.keysHandedOver || "-"],
  ]);

  w.sectionHeading("2. ROOM-BY-ROOM CONDITION LOG");
  if (insp.rooms.length === 0) {
    w.paragraph("No room entries logged.", { color: MUTED });
  } else {
    for (const r of insp.rooms) {
      w.ensureSpace(24);
      w.paragraph(`${r.room} — Condition: ${r.condition.toUpperCase()}`, {
        bold: true,
        size: 9.5,
        color: r.condition === "poor" ? RED : r.condition === "fair" ? AMBER : GREEN,
      });
      if (r.notes) w.paragraph(r.notes, { size: 8.8, indent: 10 });
    }
  }

  if (insp.overallNotes) {
    w.sectionHeading("3. OVERALL NOTES");
    w.paragraph(insp.overallNotes, { size: 9 });
  }

  w.addFooters("GreenTree PMS - Inventory & Inspection Report");
  return w.save();
}

export async function generateFinanceReportPdf(
  db: DB,
  opts?: { from?: string; to?: string; now?: string }
): Promise<Uint8Array> {
  const report = buildFinanceReport(db, opts);
  const w = new PdfWriter();
  await w.init(`Finance Report ${report.from} to ${report.to}`);
  w.drawBanner(
    "GREENTREE FINANCE & CASHFLOW REPORT",
    `Period: ${report.from} to ${report.to} | Landlord: ${db.settings.landlord.name || "Portfolio"}`
  );

  w.sectionHeading("1. EXECUTIVE FINANCIAL SUMMARY");
  w.keyValueRows([
    ["Rent Billed", fmtGBP(report.totals.rentBilled)],
    ["Rent Collected", fmtGBP(report.totals.rentCollected)],
    ["Collection Rate", `${report.totals.collectionRatePct.toFixed(1)}%`],
    ["Arrears / Outstanding", fmtGBP(report.totals.arrears)],
    ["Total Expenses", fmtGBP(report.totals.expenses)],
    ["Tax-Allowable Expenses", fmtGBP(report.totals.allowableExpenses)],
    ["Net Operating Cashflow", fmtGBP(report.totals.netCashflow)],
  ]);

  w.sectionHeading("2. MONTHLY CASHFLOW LEDGER");
  if (report.monthly.length === 0) {
    w.paragraph("No monthly activity recorded for the selected period.", { color: MUTED });
  } else {
    for (const m of report.monthly) {
      w.ensureSpace(16);
      w.paragraph(
        `${m.month}  |  Billed: ${fmtGBP(m.rentBilled)}  |  Collected: ${fmtGBP(m.rentCollected)}  |  Expenses: ${fmtGBP(m.expenses)}  |  Net: ${fmtGBP(m.netCashflow)}`,
        { size: 8.6, color: m.netCashflow < 0 ? RED : DARK }
      );
    }
  }

  w.sectionHeading("3. EXPENSE BREAKDOWN BY CATEGORY");
  if (report.byCategory.length === 0) {
    w.paragraph("No expenses recorded in this period.", { color: MUTED });
  } else {
    for (const c of report.byCategory) {
      w.ensureSpace(15);
      w.paragraph(
        `${c.category.replace("_", " ").toUpperCase()} (${c.count})  —  ${fmtGBP(c.amount)} (${c.sharePct.toFixed(1)}% of spend | Allowable: ${fmtGBP(c.allowableAmount)})`,
        { size: 8.8 }
      );
    }
  }

  w.sectionHeading("4. PROPERTY P&L & YIELD PERFORMANCE");
  for (const p of report.byProperty) {
    w.ensureSpace(22);
    w.paragraph(
      `${p.propertyName}: Collected ${fmtGBP(p.rentCollected)} (${p.collectionRatePct.toFixed(1)}%) | Expenses ${fmtGBP(p.expenses)} | Net ${fmtGBP(p.netCashflow)}${
        p.netYieldPct !== null ? ` | Net Yield ${p.netYieldPct.toFixed(2)}%` : ""
      }`,
      { size: 8.8, color: p.netCashflow < 0 ? RED : DARK }
    );
  }

  w.addFooters(`GreenTree PMS - Finance Report (${report.from} to ${report.to})`);
  return w.save();
}

export async function generateDataReportPdf(db: DB, now = today()): Promise<Uint8Array> {
  const report = buildDataReport(db, now);
  const w = new PdfWriter();
  await w.init(`Portfolio Data & Operations Report - ${report.asOf}`);
  w.drawBanner(
    "GREENTREE PORTFOLIO DATA & OPERATIONS REPORT",
    `Snapshot As Of: ${report.asOf} | Properties: ${report.portfolio.totalProperties} | Active Tenancies: ${report.portfolio.activeTenancies}`
  );

  w.sectionHeading("1. PORTFOLIO & OCCUPANCY METRICS");
  w.keyValueRows([
    ["Total Properties", String(report.portfolio.totalProperties)],
    ["Occupied / Vacant", `${report.portfolio.occupiedProperties} occupied / ${report.portfolio.vacantProperties} vacant`],
    ["Occupancy Rate", `${report.portfolio.occupancyRatePct.toFixed(1)}%`],
    ["Active Tenancies / Tenants", `${report.portfolio.activeTenancies} tenancies / ${report.portfolio.totalTenants} tenants`],
    ["Monthly Rent Roll", fmtGBP(report.portfolio.monthlyRentRoll)],
    ["Average Monthly Rent", fmtGBP(report.portfolio.avgMonthlyRent)],
    ["Recorded Portfolio Value", report.portfolio.totalPortfolioValue > 0 ? fmtGBP(report.portfolio.totalPortfolioValue) : "-"],
  ]);

  w.sectionHeading("2. RENT COLLECTION & ARREARS AGING");
  w.keyValueRows([
    ["Collection Rate (Due/Past)", `${report.rentHealth.collectionRatePct.toFixed(1)}%`],
    ["Status Counts", `Paid: ${report.rentHealth.paidCount} | Partial: ${report.rentHealth.partialCount} | Overdue: ${report.rentHealth.overdueCount} | Due: ${report.rentHealth.dueCount}`],
    ["Total Outstanding", fmtGBP(report.rentHealth.totalOutstanding)],
    ["Aging 1-30 Days", `${report.rentHealth.aging.days1to30.count} item(s) — ${fmtGBP(report.rentHealth.aging.days1to30.amount)}`],
    ["Aging 31-60 Days", `${report.rentHealth.aging.days31to60.count} item(s) — ${fmtGBP(report.rentHealth.aging.days31to60.amount)}`],
    ["Aging 60+ Days", `${report.rentHealth.aging.daysOver60.count} item(s) — ${fmtGBP(report.rentHealth.aging.daysOver60.amount)}`],
  ]);

  w.sectionHeading("3. COMPLIANCE, MAINTENANCE & INSPECTIONS");
  w.keyValueRows([
    ["Compliance Health Score", `${report.compliance.complianceScorePct.toFixed(1)}% (${report.compliance.compliantProperties}/${report.portfolio.totalProperties} properties compliant)`],
    ["Certificates Status", `Expired: ${report.compliance.expiredDocs} | Expiring (60d): ${report.compliance.expiringDocs60d} | Total Docs: ${report.compliance.totalDocuments}`],
    ["Maintenance Tickets", `Open: ${report.maintenance.openTickets} (${report.maintenance.highOrEmergencyOpen} high/emergency) | Resolved: ${report.maintenance.resolvedTickets}`],
    ["Maintenance Spend & SLA", `Total Spend: ${fmtGBP(report.maintenance.totalSpend)} | Avg Resolution: ${report.maintenance.avgResolutionDays !== null ? `${report.maintenance.avgResolutionDays} days` : "-"}`],
    ["Inspections Logged", `Total: ${report.inspections.total} (Check-in: ${report.inspections.checkIn}, Routine: ${report.inspections.routine}, Check-out: ${report.inspections.checkOut})`],
  ]);

  w.sectionHeading("4. PROPERTY-BY-PROPERTY OPERATIONAL MATRIX");
  for (const p of report.propertyMatrix) {
    w.ensureSpace(18);
    w.paragraph(
      `${p.propertyName} (${p.postcode}) — ${p.occupied ? "OCCUPIED" : "VACANT"} | Rent: ${fmtGBP(p.monthlyRent)}/mo | Overdue: ${fmtGBP(p.overdueAmount)} | Open Repairs: ${p.openRepairs} | Compliance Issues: ${p.complianceIssues}`,
      { size: 8.6, color: p.overdueAmount > 0 || p.complianceIssues > 0 ? RED : DARK }
    );
  }

  w.addFooters(`GreenTree PMS - Data Report (${report.asOf})`);
  return w.save();
}
