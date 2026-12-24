import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { getProperty, newId, readDB, today, writeDB } from "@/lib/db";
import type { Inspection, InspectionType } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const propertyId = url.searchParams.get("propertyId");

  const inspections = db.inspections
    .filter((i) => !propertyId || i.propertyId === propertyId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((i) => ({
      ...i,
      propertyName: getProperty(db, i.propertyId)?.name ?? "Unknown",
    }));

  return apiJson({ inspections });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<Inspection> | null;
  if (!body || !body.propertyId) {
    return apiError("propertyId is required", 400);
  }
  if (!getProperty(db, body.propertyId)) {
    return apiError("Property not found", 404);
  }

  const inspection: Inspection = {
    id: newId(),
    propertyId: body.propertyId,
    tenancyId: body.tenancyId || undefined,
    type: (body.type as InspectionType) || "check_in",
    date: body.date || today(),
    inspector: body.inspector?.trim() || undefined,
    gasMeter: body.gasMeter?.trim() || undefined,
    electricMeter: body.electricMeter?.trim() || undefined,
    waterMeter: body.waterMeter?.trim() || undefined,
    keysHandedOver: body.keysHandedOver?.trim() || undefined,
    rooms: Array.isArray(body.rooms) ? body.rooms : [],
    overallNotes: body.overallNotes?.trim() || undefined,
    createdAt: today(),
  };

  db.inspections.push(inspection);
  writeDB(db);
  return apiJson({ inspection }, 201);
}
