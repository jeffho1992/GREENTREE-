import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, normalizeTenancyStatus, outstandingAmount } from "@/lib/db";
import { paymentStatus, generateSchedule } from "@/lib/rent";
import { complianceFor, countBadItems } from "@/lib/compliance";
import { locales } from "@/lib/i18n";
import {
  generatePortfolioSummaryPdf,
  generateRentStatementPdf,
  generateTenancyAgreementPdf,
  pdfSafeText,
} from "@/lib/pdf";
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
