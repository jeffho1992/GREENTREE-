import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { DB, DocumentRec, ID, Property, RentPayment, Tenancy, Tenant } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

const EMPTY: DB = {
  properties: [],
  tenants: [],
  tenancies: [],
  documents: [],
  rentPayments: [],
};

export function readDB(): DB {
  try {
    const raw = fs.readFileSync(DB_FILE, "utf8");
    return { ...EMPTY, ...JSON.parse(raw) };
  } catch {
    return { ...EMPTY };
  }
}

export function writeDB(db: DB) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_FILE);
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

export function daysUntil(date: string): number {
  return Math.round((new Date(date + "T00:00:00Z").getTime() - new Date(today() + "T00:00:00Z").getTime()) / 86400000);
}

export function fmtGBP(n: number): string {
  return "£" + n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
