import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB, writeDB } from "@/lib/db";
import type { Tenant } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  const tenant = db.tenants.find((t) => t.id === id);
  if (!tenant) return apiError("Tenant not found", 404);
  return apiJson({ tenant });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  const tenant = db.tenants.find((t) => t.id === id);
  if (!tenant) return apiError("Tenant not found", 404);

  const body = (await req.json().catch(() => null)) as Partial<Tenant> | null;
  if (!body) return apiError("Invalid JSON body", 400);

  if (body.name !== undefined) tenant.name = body.name.trim();
  if (body.email !== undefined) tenant.email = body.email.trim() || undefined;
  if (body.phone !== undefined) tenant.phone = body.phone.trim() || undefined;
  if (body.notes !== undefined) tenant.notes = body.notes.trim() || undefined;

  writeDB(db);
  return apiJson({ tenant });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  if (!db.tenants.some((t) => t.id === id)) return apiError("Tenant not found", 404);

  db.tenants = db.tenants.filter((t) => t.id !== id);
  for (const ten of db.tenancies) {
    ten.tenantIds = ten.tenantIds.filter((x) => x !== id);
  }
  writeDB(db);
  return apiJson({ deleted: true });
}
