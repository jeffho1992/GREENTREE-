import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import {
  addDays,
  addMonths,
  getProperty,
  getTenant,
  paymentsForTenancy,
  readDB,
  today,
  writeDB,
} from "@/lib/db";
import { generateSchedule, paymentStatus } from "@/lib/rent";
import type { Tenancy } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  const tenancy = db.tenancies.find((t) => t.id === id);
  if (!tenancy) return apiError("Tenancy not found", 404);

  const property = getProperty(db, tenancy.propertyId);
  const tenants = tenancy.tenantIds.map((tid) => getTenant(db, tid)).filter(Boolean);
  const payments = paymentsForTenancy(db, id).map((p) => ({ ...p, status: paymentStatus(p) }));
  const documents = db.documents.filter((d) => d.tenancyId === id);

  return apiJson({ tenancy, property, tenants, payments, documents });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  const t = db.tenancies.find((x) => x.id === id);
  if (!t) return apiError("Tenancy not found", 404);

  const body = (await req.json().catch(() => null)) as
    | (Partial<Tenancy> & { action?: "end" | "extend" })
    | null;
  if (!body) return apiError("Invalid JSON body", 400);

  if (body.action === "end") {
    t.status = "ended";
    t.endDate = body.endDate || today();
    db.rentPayments = db.rentPayments.filter(
      (p) => !(p.tenancyId === t.id && !p.paidDate && p.dueDate > t.endDate!)
    );
    writeDB(db);
    return apiJson({ tenancy: t });
  }

  if (body.action === "extend") {
    if (t.status === "ended") return apiError("Cannot extend an ended tenancy", 400);
    const existing = paymentsForTenancy(db, t.id);
    const last = existing[existing.length - 1];
    const from = !last
      ? t.startDate
      : t.rentFrequency === "monthly"
        ? addMonths(last.dueDate, 1)
        : addDays(last.dueDate, 7);
    const added = generateSchedule(t, from);
    db.rentPayments.push(...added);
    writeDB(db);
    return apiJson({ tenancy: t, addedCount: added.length });
  }

  if (body.tenantIds !== undefined) t.tenantIds = body.tenantIds;
  if (body.startDate !== undefined) t.startDate = body.startDate;
  if (body.endDate !== undefined) t.endDate = body.endDate || undefined;
  if (body.rentAmount !== undefined) t.rentAmount = Number(body.rentAmount);
  if (body.rentFrequency !== undefined) t.rentFrequency = body.rentFrequency;
  if (body.depositAmount !== undefined) t.depositAmount = body.depositAmount ? Number(body.depositAmount) : undefined;
  if (body.depositScheme !== undefined) t.depositScheme = body.depositScheme;
  if (body.depositProtectedDate !== undefined) t.depositProtectedDate = body.depositProtectedDate || undefined;
  if (body.howToRentGiven !== undefined) t.howToRentGiven = Boolean(body.howToRentGiven);
  if (body.rightToRentChecked !== undefined) t.rightToRentChecked = Boolean(body.rightToRentChecked);
  if (body.status !== undefined) t.status = body.status;
  if (body.notes !== undefined) t.notes = body.notes?.trim() || undefined;

  writeDB(db);
  return apiJson({ tenancy: t });
}
