import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { getProperty, getTenant, newId, readDB, today, writeDB } from "@/lib/db";
import { generateSchedule } from "@/lib/rent";
import type { Tenancy } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const tenancies = [...db.tenancies]
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .map((ten) => ({
      ...ten,
      propertyName: getProperty(db, ten.propertyId)?.name ?? "—",
      tenantNames: ten.tenantIds.map((id) => getTenant(db, id)?.name ?? "?"),
    }));
  return apiJson({ tenancies });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<Tenancy> | null;
  if (!body || !body.propertyId || !body.startDate || !body.rentAmount) {
    return apiError("propertyId, startDate, and rentAmount are required", 400);
  }
  if (!db.properties.some((p) => p.id === body.propertyId)) {
    return apiError("Property not found", 404);
  }

  const tenancy: Tenancy = {
    id: newId(),
    propertyId: body.propertyId,
    tenantIds: Array.isArray(body.tenantIds) ? body.tenantIds : [],
    startDate: body.startDate,
    endDate: body.endDate || undefined,
    rentAmount: Number(body.rentAmount),
    rentFrequency: body.rentFrequency === "weekly" ? "weekly" : "monthly",
    depositAmount: body.depositAmount ? Number(body.depositAmount) : undefined,
    depositScheme: body.depositScheme ?? "DPS",
    depositProtectedDate: body.depositProtectedDate || undefined,
    howToRentGiven: Boolean(body.howToRentGiven),
    rightToRentChecked: Boolean(body.rightToRentChecked),
    status: body.startDate > today() ? "upcoming" : "active",
    notes: body.notes?.trim() || undefined,
    createdAt: today(),
  };

  db.tenancies.push(tenancy);
  db.rentPayments.push(...generateSchedule(tenancy, tenancy.startDate));
  writeDB(db);
  return apiJson({ tenancy }, 201);
}
