import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { getProperty, newId, readDB, today, writeDB } from "@/lib/db";
import type { Tenant } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const tenants = db.tenants.map((ten) => {
    const cur = db.tenancies.find((x) => x.status === "active" && x.tenantIds.includes(ten.id));
    const prop = cur ? getProperty(db, cur.propertyId) : undefined;
    return {
      ...ten,
      currentTenancyId: cur?.id ?? null,
      currentPropertyName: prop?.name ?? null,
    };
  });
  return apiJson({ tenants });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<Tenant> | null;
  if (!body || !body.name?.trim()) return apiError("name is required", 400);

  const tenant: Tenant = {
    id: newId(),
    name: body.name.trim(),
    email: body.email?.trim() || undefined,
    phone: body.phone?.trim() || undefined,
    notes: body.notes?.trim() || undefined,
    createdAt: today(),
  };
  db.tenants.push(tenant);
  writeDB(db);
  return apiJson({ tenant }, 201);
}
