import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, normalizeTenancyStatus, outstandingAmount } from "@/lib/db";
import { applyTenancyRenewal, paymentStatus, generateSchedule } from "@/lib/rent";
import { complianceFor, countBadItems } from "@/lib/compliance";
import { locales } from "@/lib/i18n";
import {
  generateDataReportPdf,
  generateFinanceReportPdf,
  generateInspectionReportPdf,
  generatePortfolioSummaryPdf,
  generateRentStatementPdf,
  generateSection13NoticePdf,
  generateTaxSummaryCsv,
  generateTaxSummaryPdf,
  generateTenancyAgreementPdf,
  pdfSafeText,
} from "@/lib/pdf";
import {
  buildDataReport,
  buildFinanceReport,
  dataReportToCsv,
  exportDatasetCsv,
  financeReportToCsv,
} from "@/lib/analytics";
import {
  checkDepositCompliance,
  checkNoticeReadiness,
  computeTaxYearSummary,
  maxHoldingDeposit,
  maxSecurityDeposit,
  ukTaxYearRange,
} from "@/lib/uk";
import { getPendingReminders, isSmtpConfigured } from "@/lib/reminders";
import { requireAuth } from "@/lib/api";
import type { DB } from "@/lib/types";

function makeSampleDB(): DB {
  return {
    properties: [
      {
        id: "prop-1",
        name: "12 Oak Avenue",
        addressLine1: "12 Oak Avenue",
        city: "Manchester",
        postcode: "M1 4AB",
        propertyType: "house",
        bedrooms: 3,
        hasGas: true,
        licenceRequired: false,
        currentValue: 240000,
        createdAt: "2026-01-01",
      },
    ],
    tenants: [
      {
        id: "ten-1",
        name: "Alice Wong",
        email: "alice@example.com",
        phone: "07700900123",
        createdAt: "2026-01-01",
      },
    ],
    tenancies: [
      {
        id: "tcy-1",
        propertyId: "prop-1",
        tenantIds: ["ten-1"],
        startDate: "2026-01-01",
        endDate: "2026-12-31",
        rentAmount: 1200,
        rentFrequency: "monthly",
        depositAmount: 1380,
        depositScheme: "DPS",
        depositProtectedDate: "2026-01-05",
        howToRentGiven: true,
        rightToRentChecked: true,
        status: "active",
        notes: "No pets without written consent. 中文備註測試",
        createdAt: "2026-01-01",
      },
    ],
    documents: [
      {
        id: "doc-1",
        propertyId: "prop-1",
        type: "gas_safety",
        name: "CP12 Gas Safety 2026",
        issueDate: "2025-12-20",
        expiryDate: "2026-12-30",
        createdAt: "2025-12-20",
      },
      {
        id: "doc-2",
        propertyId: "prop-1",
        type: "epc",
        name: "EPC Rating C",
        issueDate: "2024-01-01",
        expiryDate: "2034-01-01",
        createdAt: "2024-01-01",
      },
    ],
    rentPayments: [
      {
        id: "pay-1",
        tenancyId: "tcy-1",
        dueDate: "2026-11-01",
        amount: 1200,
        paidDate: "2026-11-01",
        paidAmount: 1200,
        method: "bank",
      },
      {
        id: "pay-2",
        tenancyId: "tcy-1",
        dueDate: "2026-12-01",
        amount: 1200,
        paidDate: "2026-12-02",
        paidAmount: 700,
        method: "bank",
      },
      {
        id: "pay-3",
        tenancyId: "tcy-1",
        dueDate: "2026-12-27",
        amount: 1200,
      },
    ],
    settings: {
      ...DEFAULT_SETTINGS,
      landlord: {
        name: "GreenTree Landlord",
        company: "GreenTree Lettings Ltd",
        address: "1 High Street, London, E1 1AA",
        email: "landlord@greentree.uk",
        phone: "02079460000",
        bankDetails: "GreenTree Lettings | Sort 20-00-00 | Acc 12345678",
      },
      apiKey: "secret-mobile-key",
    },
    reminderLogs: [],
    maintenanceTickets: [],
    expenses: [
      {
        id: "exp-1",
        propertyId: "prop-1",
        date: "2026-06-15",
        category: "repairs",
        description: "Boiler service",
        amount: 180,
        allowableForTax: true,
      },
      {
        id: "exp-2",
        propertyId: "prop-1",
        date: "2026-07-01",
        category: "other",
        description: "Capital upgrade",
        amount: 500,
        allowableForTax: false,
      },
    ],
    inspections: [
      {
        id: "insp-1",
        propertyId: "prop-1",
        tenancyId: "tcy-1",
        type: "check_in",
        date: "2026-01-01",
        inspector: "GreenTree Landlord",
        gasMeter: "12345",
        electricMeter: "67890",
        keysHandedOver: "2 front door keys",
        rooms: [{ room: "Living Room", condition: "good", notes: "Clean" }],
        createdAt: "2026-01-01",
      },
    ],
  };
}

describe("Rent & Tenancy core logic", () => {
  it("calculates partial payment outstanding balance accurately", () => {
    const db = makeSampleDB();
    expect(outstandingAmount(db.rentPayments[0])).toBe(0);
    expect(outstandingAmount(db.rentPayments[1])).toBe(500);
    expect(outstandingAmount(db.rentPayments[2])).toBe(1200);
    expect(paymentStatus(db.rentPayments[1], "2026-12-24")).toBe("partial");
    expect(paymentStatus(db.rentPayments[2], "2026-12-24")).toBe("due");
  });

  it("auto-transitions upcoming tenancy to active when startDate has passed", () => {
    const db = makeSampleDB();
    const upcoming = { ...db.tenancies[0], status: "upcoming" as const, startDate: "2026-12-20" };
    expect(normalizeTenancyStatus(upcoming, "2026-12-24").status).toBe("active");
    expect(normalizeTenancyStatus(upcoming, "2026-12-19").status).toBe("upcoming");
  });

  it("generates rent schedule bounded by endDate", () => {
    const db = makeSampleDB();
    const sched = generateSchedule({ ...db.tenancies[0], endDate: "2026-03-15" }, "2026-01-01", 12);
    expect(sched.map((s) => s.dueDate)).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
  });

  it("evaluates UK compliance checklist", () => {
    const db = makeSampleDB();
    const items = complianceFor(db, db.properties[0], db.tenancies[0], locales.en);
    expect(items.find((i) => i.key === "epc")?.status).toBe("ok");
    expect(items.find((i) => i.key === "eicr")?.status).toBe("missing");
    expect(countBadItems(items)).toBeGreaterThan(0);
  });
});

describe("PDF generation (AST, Rent Statement, Portfolio)", () => {
  it("sanitizes CJK/special chars safely for WinAnsi", () => {
    expect(pdfSafeText("Rent £1,200 — 測試")).toContain("£1,200 -");
  });

  it("generates valid Tenancy Agreement (AST) PDF bytes", async () => {
    const db = makeSampleDB();
    const bytes = await generateTenancyAgreementPdf(db, "tcy-1");
    expect(bytes.length).toBeGreaterThan(1000);
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("generates valid Rent Statement PDF bytes", async () => {
    const db = makeSampleDB();
    const bytes = await generateRentStatementPdf(db, "tcy-1", { from: "2026-11-01", to: "2026-12-31" });
    expect(bytes.length).toBeGreaterThan(1000);
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("generates valid Portfolio Summary PDF bytes", async () => {
    const db = makeSampleDB();
    const bytes = await generatePortfolioSummaryPdf(db);
    expect(bytes.length).toBeGreaterThan(1000);
    expect(Buffer.from(bytes.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });
});

describe("Email Reminders & Shared API Auth", () => {
  it("detects overdue/partial rent, upcoming rent due, and expiring documents", () => {
    const db = makeSampleDB();
    const pending = getPendingReminders(db, "2026-12-24");
    const types = pending.map((p) => p.type);
    expect(types).toContain("rent_overdue");
    expect(types).toContain("rent_due");
    expect(types).toContain("doc_expiring");
    expect(isSmtpConfigured(db.settings)).toBe(false);
  });

  it("enforces Bearer / X-API-Key / query apiKey when configured", () => {
    const db = makeSampleDB();
    const unauth = new Request("http://localhost:3000/api/v1/dashboard");
    expect(requireAuth(unauth, db)?.status).toBe(401);

    const bearer = new Request("http://localhost:3000/api/v1/dashboard", {
      headers: { Authorization: "Bearer secret-mobile-key" },
    });
    expect(requireAuth(bearer, db)).toBeNull();

    const query = new Request("http://localhost:3000/api/v1/reports/portfolio-summary?apiKey=secret-mobile-key");
    expect(requireAuth(query, db)).toBeNull();
  });
});

describe("OpenRent UK statutory rules, Finance/Tax & new PDFs", () => {
  it("enforces Tenant Fees Act 2019 1-week holding & 5/6-week security deposit caps", () => {
    expect(maxHoldingDeposit(1200, "monthly")).toBe(276.92);
    expect(maxSecurityDeposit(1200, "monthly")).toEqual({ weeks: 5, maxAmount: 1384.61 });
    expect(maxSecurityDeposit(5000, "monthly").weeks).toBe(6);

    const db = makeSampleDB();
    const okCheck = checkDepositCompliance(db.tenancies[0], "2026-01-10");
    expect(okCheck.securityDepositExceedsCap).toBe(false);
    expect(okCheck.protectionOverdue).toBe(false);

    const badTenancy = { ...db.tenancies[0], depositAmount: 2000, depositProtectedDate: undefined };
    const badCheck = checkDepositCompliance(badTenancy, "2026-03-01");
    expect(badCheck.securityDepositExceedsCap).toBe(true);
    expect(badCheck.protectionOverdue).toBe(true);
  });

  it("checks statutory notice readiness blockers accurately", () => {
    const db = makeSampleDB();
    const res = checkNoticeReadiness(db, db.properties[0], db.tenancies[0]);
    expect(res.ready).toBe(false);
    expect(res.blockers.some((b) => b.key === "eicr")).toBe(true);
  });

  it("computes UK tax year (6 Apr – 5 Apr) P&L, allowable expenses & yield", () => {
    expect(ukTaxYearRange(2026)).toEqual({ from: "2026-04-06", to: "2027-04-05", label: "2026/27" });
    const db = makeSampleDB();
    const summary = computeTaxYearSummary(db, 2026);
    expect(summary.totalRentCollected).toBe(1900);
    expect(summary.totalExpenses).toBe(680);
    expect(summary.totalAllowableExpenses).toBe(180);
    expect(summary.netTaxableProfit).toBe(1720);
    expect(summary.byProperty[0].grossYieldPct).toBeCloseTo(0.79, 2);
  });

  it("generates valid Section 13, UK Tax Summary (PDF + CSV) and Inspection PDFs", async () => {
    const db = makeSampleDB();
    const s13 = await generateSection13NoticePdf(db, "tcy-1", 1300, "2027-02-01");
    expect(Buffer.from(s13.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    const taxPdf = await generateTaxSummaryPdf(db, 2026);
    expect(Buffer.from(taxPdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    const csv = generateTaxSummaryCsv(db, 2026);
    expect(csv).toContain("RENT_INCOME");
    expect(csv).toContain("EXPENSE");

    const inspPdf = await generateInspectionReportPdf(db, "insp-1");
    expect(Buffer.from(inspPdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");
  });

  it("neutralizes spreadsheet formulas in CSV, flags unprotected deposits, and handles renewal schedules", () => {
    const db = makeSampleDB();
    db.expenses.push({
      id: "exp-formula",
      propertyId: "prop-1",
      date: "2026-07-01",
      category: "other",
      description: "=SUM(A1:A2)",
      amount: 10,
      allowableForTax: true,
    });
    const csv = generateTaxSummaryCsv(db, 2026);
    expect(csv).toContain("'=SUM(A1:A2)");

    const unprotected = {
      ...db.tenancies[0],
      depositScheme: "none" as const,
      depositReceivedDate: "2025-12-01",
      depositProtectedDate: undefined,
    };
    const depCheck = checkDepositCompliance(unprotected, "2026-01-05");
    expect(depCheck.protectionDeadline).toBe("2025-12-31");
    expect(depCheck.protectionOverdue).toBe(true);

    const tcy = db.tenancies[0];
    db.rentPayments.push({
      id: "rp-partial-future",
      tenancyId: tcy.id,
      dueDate: "2027-02-01",
      amount: 1200,
      paidDate: "2027-01-10",
      paidAmount: 400,
    });
    applyTenancyRenewal(db, tcy, {
      mode: "renew",
      newEndDate: "2027-12-31",
      newRent: 1350,
      effectiveDate: "2027-02-01",
      refDate: "2026-12-24",
    });
    expect(tcy.rentAmount).toBe(1200);
    const partial = db.rentPayments.find((p) => p.id === "rp-partial-future");
    expect(partial?.amount).toBe(1350);
    expect(db.rentPayments.some((p) => p.dueDate === "2027-03-01" && p.amount === 1350)).toBe(true);
  });

  it("builds Finance Report and Data Report analytics, PDFs, and safe CSV dataset exports", async () => {
    const db = makeSampleDB();
    db.expenses.push({
      id: "exp-fin-1",
      propertyId: "prop-1",
      date: "2026-06-15",
      category: "repairs",
      description: "=HYPERLINK(bad)",
      amount: 250,
      allowableForTax: true,
    });
    db.rentPayments.push({
      id: "rp-overdue-45d",
      tenancyId: "tcy-1",
      dueDate: "2026-11-01",
      amount: 1200,
    });

    const fin = buildFinanceReport(db, { from: "2026-01-01", to: "2026-12-31", now: "2026-12-24" });
    expect(fin.totals.expenses).toBe(930);
    expect(fin.totals.rentCollected).toBeGreaterThan(0);
    expect(fin.byCategory.some((c) => c.category === "repairs")).toBe(true);
    expect(fin.byProperty.length).toBe(1);

    const dataRep = buildDataReport(db, "2026-12-24");
    expect(dataRep.portfolio.occupancyRatePct).toBe(100);
    expect(dataRep.rentHealth.aging.days31to60.count).toBeGreaterThanOrEqual(1);
    expect(dataRep.propertyMatrix.length).toBe(1);

    const finPdf = await generateFinanceReportPdf(db, { from: "2026-01-01", to: "2026-12-31", now: "2026-12-24" });
    expect(Buffer.from(finPdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    const dataPdf = await generateDataReportPdf(db, "2026-12-24");
    expect(Buffer.from(dataPdf.slice(0, 5)).toString("ascii")).toBe("%PDF-");

    expect(financeReportToCsv(fin)).toContain("MONTHLY");
    expect(dataReportToCsv(dataRep)).toContain("12 Oak Avenue");
    expect(exportDatasetCsv(db, "expenses")).toContain("'=HYPERLINK(bad)");

    // Regression: collection rate stays bounded 0-100% across period boundaries,
    // long ranges >60 months keep all months, and same-day due rent is not overdue.
    db.rentPayments.push({
      id: "rp-prepaid-next",
      tenancyId: "tcy-1",
      dueDate: "2027-01-01",
      amount: 1200,
      paidDate: "2026-12-20",
      paidAmount: 1200,
    });
    db.rentPayments.push({
      id: "rp-due-today",
      tenancyId: "tcy-1",
      dueDate: "2026-12-24",
      amount: 1200,
    });
    const longFin = buildFinanceReport(db, { from: "2020-01-01", to: "2026-12-31", now: "2026-12-24" });
    expect(longFin.monthly.length).toBe(84);
    expect(longFin.totals.collectionRatePct).toBeLessThanOrEqual(100);
    const dataToday = buildDataReport(db, "2026-12-24");
    expect(dataToday.propertyMatrix[0]?.overdueAmount).toBe(1700); // 500 partial Dec 1 + 1200 Nov 1, NOT Dec 24 due today
  });
});
