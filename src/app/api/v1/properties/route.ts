import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { complianceFor, countBadItems } from "@/lib/compliance";
import { activeTenancyForProperty, newId, readDB, today, writeDB } from "@/lib/db";
import { locales } from "@/lib/i18n";
import type { Property } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const properties = db.properties.map((p) => {
    const activeTenancy = activeTenancyForProperty(db, p.id);
    const compliance = complianceFor(db, p, activeTenancy, locales.en);
    return {
      ...p,
      activeTenancyId: activeTenancy?.id ?? null,
      activeRentAmount: activeTenancy?.rentAmount ?? null,
      activeRentFrequency: activeTenancy?.rentFrequency ?? null,
      complianceIssues: countBadItems(compliance),
    };
  });

  return apiJson({ properties });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<Property> | null;
  if (!body || !body.name?.trim() || !body.addressLine1?.trim() || !body.city?.trim() || !body.postcode?.trim()) {
    return apiError("name, addressLine1, city, and postcode are required", 400);
  }

  const prop: Property = {
    id: newId(),
    name: body.name.trim(),
    addressLine1: body.addressLine1.trim(),
    addressLine2: body.addressLine2?.trim() || undefined,
    city: body.city.trim(),
    postcode: body.postcode.trim(),
    propertyType: body.propertyType ?? "house",
    bedrooms: Number(body.bedrooms ?? 1),
    hasGas: Boolean(body.hasGas ?? true),
    licenceRequired: Boolean(body.licenceRequired ?? false),
    notes: body.notes?.trim() || undefined,
    createdAt: today(),
  };

  db.properties.push(prop);
  writeDB(db);
  return apiJson({ property: prop }, 201);
}
