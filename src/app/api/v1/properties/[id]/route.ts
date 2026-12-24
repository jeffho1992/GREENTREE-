import fs from "node:fs";
import path from "node:path";
import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { complianceFor } from "@/lib/compliance";
import {
  activeTenancyForProperty,
  documentsForProperty,
  getUploadDir,
  readDB,
  tenanciesForProperty,
  writeDB,
} from "@/lib/db";
import { locales } from "@/lib/i18n";
import type { Property } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  const property = db.properties.find((p) => p.id === id);
  if (!property) return apiError("Property not found", 404);

  const lang = new URL(req.url).searchParams.get("lang") === "zh" ? "zh" : "en";
  const active = activeTenancyForProperty(db, id);
  return apiJson({
    property,
    tenancies: tenanciesForProperty(db, id),
    documents: documentsForProperty(db, id),
    compliance: complianceFor(db, property, active, locales[lang]),
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  const p = db.properties.find((x) => x.id === id);
  if (!p) return apiError("Property not found", 404);

  const body = (await req.json().catch(() => null)) as Partial<Property> | null;
  if (!body) return apiError("Invalid JSON body", 400);

  if (body.name !== undefined) p.name = body.name.trim();
  if (body.addressLine1 !== undefined) p.addressLine1 = body.addressLine1.trim();
  if (body.addressLine2 !== undefined) p.addressLine2 = body.addressLine2.trim() || undefined;
  if (body.city !== undefined) p.city = body.city.trim();
  if (body.postcode !== undefined) p.postcode = body.postcode.trim();
  if (body.propertyType !== undefined) p.propertyType = body.propertyType;
  if (body.bedrooms !== undefined) p.bedrooms = Number(body.bedrooms);
  if (body.hasGas !== undefined) p.hasGas = Boolean(body.hasGas);
  if (body.licenceRequired !== undefined) p.licenceRequired = Boolean(body.licenceRequired);
  if (body.notes !== undefined) p.notes = body.notes.trim() || undefined;

  writeDB(db);
  return apiJson({ property: p });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  if (!db.properties.some((p) => p.id === id)) return apiError("Property not found", 404);

  const tenancyIds = db.tenancies.filter((t) => t.propertyId === id).map((t) => t.id);
  db.properties = db.properties.filter((p) => p.id !== id);
  db.tenancies = db.tenancies.filter((t) => t.propertyId !== id);
  db.rentPayments = db.rentPayments.filter((r) => !tenancyIds.includes(r.tenancyId));
  for (const d of db.documents.filter((d) => d.propertyId === id)) {
    if (d.fileName) {
      try {
        fs.unlinkSync(path.join(getUploadDir(), path.basename(d.fileName)));
      } catch {
        // ignore
      }
    }
  }
  db.documents = db.documents.filter((d) => d.propertyId !== id);
  writeDB(db);
  return apiJson({ deleted: true });
}
