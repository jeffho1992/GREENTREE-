import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { AppSettings, DB, DocumentRec, ID, Property, RentPayment, Tenancy, Tenant } from "./types";

function getDataDir(): string {
  return process.env.GREENTREE_DATA_DIR || path.join(process.cwd(), "data");
}

function getDbFile(): string {
  return path.join(getDataDir(), "db.json");
}

export function getUploadDir(): string {
  return path.join(getDataDir(), "uploads");
}

export const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

export const DEFAULT_SETTINGS: AppSettings = {
  landlord: {
    name: "GreenTree Properties",
    company: "",
    address: "",
    email: "",
    phone: "",
    bankDetails: "",
  },
  smtp: {
    host: "",
    port: 587,
    secure: false,
    user: "",
    pass: "",
    from: "",
  },
  reminders: {
    enabled: true,
    rentDueDaysBefore: 5,
    rentOverdueEnabled: true,
    docExpiryDaysBefore: 60,
    ccLandlord: true,
  },
  apiKey: "",
};

const EMPTY: DB = {
  properties: [],
  tenants: [],
  tenancies: [],
  documents: [],
  rentPayments: [],
  settings: DEFAULT_SETTINGS,
  reminderLogs: [],
  maintenanceTickets: [],
  expenses: [],
  inspections: [],
};

export function normalizeTenancyStatus(t: Tenancy, refDate = today()): Tenancy {
  if (t.status === "upcoming" && t.startDate <= refDate) {
    return { ...t, status: "active" };
  }
  return t;
}

export function readDB(): DB {
  try {
    const raw = fs.readFileSync(getDbFile(), "utf8");
    const parsed = JSON.parse(raw) as Partial<DB>;
    const refDate = today();
    const tenancies = (parsed.tenancies ?? []).map((t) => normalizeTenancyStatus(t, refDate));
    const settings: AppSettings = {
      landlord: { ...DEFAULT_SETTINGS.landlord, ...(parsed.settings?.landlord ?? {}) },
      smtp: { ...DEFAULT_SETTINGS.smtp, ...(parsed.settings?.smtp ?? {}) },
      reminders: { ...DEFAULT_SETTINGS.reminders, ...(parsed.settings?.reminders ?? {}) },
      apiKey: parsed.settings?.apiKey ?? DEFAULT_SETTINGS.apiKey,
    };
    return {
      properties: parsed.properties ?? [],
      tenants: parsed.tenants ?? [],
      tenancies,
      documents: parsed.documents ?? [],
      rentPayments: parsed.rentPayments ?? [],
      settings,
      reminderLogs: parsed.reminderLogs ?? [],
      maintenanceTickets: parsed.maintenanceTickets ?? [],
      expenses: parsed.expenses ?? [],
      inspections: parsed.inspections ?? [],
    };
  } catch {
    return {
      ...EMPTY,
      properties: [],
      tenants: [],
      tenancies: [],
      documents: [],
      rentPayments: [],
      reminderLogs: [],
      maintenanceTickets: [],
      expenses: [],
      inspections: [],
      settings: {
        landlord: { ...DEFAULT_SETTINGS.landlord },
        smtp: { ...DEFAULT_SETTINGS.smtp },
        reminders: { ...DEFAULT_SETTINGS.reminders },
        apiKey: "",
      },
    };
  }
}

export function writeDB(db: DB) {
  const dir = getDataDir();
  const dbFile = getDbFile();
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${dbFile}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, dbFile);
}

export function newId(): ID {
  return crypto.randomUUID();
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------- helpers ----------

export function getProperty(db: DB, id: ID): Property | undefined {
  return db.properties.find((p) => p.id === id);
}
export function getTenant(db: DB, id: ID): Tenant | undefined {
  return db.tenants.find((t) => t.id === id);
}
export function getTenancy(db: DB, id: ID): Tenancy | undefined {
  return db.tenancies.find((t) => t.id === id);
}

export function formatAddress(p: Property): string {
  return [p.addressLine1, p.addressLine2, p.city, p.postcode].filter(Boolean).join(", ");
}

export function tenanciesForProperty(db: DB, propertyId: ID): Tenancy[] {
  return db.tenancies
    .filter((t) => t.propertyId === propertyId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export function activeTenancyForProperty(db: DB, propertyId: ID): Tenancy | undefined {
  return tenanciesForProperty(db, propertyId).find((t) => t.status === "active");
}

export function documentsForProperty(db: DB, propertyId: ID): DocumentRec[] {
  return db.documents
    .filter((d) => d.propertyId === propertyId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function paymentsForTenancy(db: DB, tenancyId: ID): RentPayment[] {
  return db.rentPayments
    .filter((p) => p.tenancyId === tenancyId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function outstandingAmount(p: RentPayment): number {
  if (!p.paidDate) return p.amount;
  const paid = p.paidAmount ?? p.amount;
  return Math.max(0, Number((p.amount - paid).toFixed(2)));
}

// ---------- dates ----------

export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  dt.setUTCDate(Math.min(d, last));
  return dt.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const dt = new Date(date + "T00:00:00Z");
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function daysUntil(date: string, fromDate = today()): number {
  return Math.round(
    (new Date(date + "T00:00:00Z").getTime() - new Date(fromDate + "T00:00:00Z").getTime()) / 86400000
  );
}

export function fmtGBP(n: number): string {
  return "£" + n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
