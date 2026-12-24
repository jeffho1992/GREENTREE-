import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB, writeDB } from "@/lib/db";
import { applyTenancyRenewal } from "@/lib/rent";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const tenancy = db.tenancies.find((t) => t.id === id);
  if (!tenancy) return apiError("Tenancy not found", 404);

  const body = (await req.json().catch(() => null)) as {
    mode?: "renew" | "periodic" | "section13";
    newEndDate?: string;
    newRent?: number;
    effectiveDate?: string;
    notes?: string;
  } | null;

  if (!body) return apiError("Invalid JSON body", 400);

  applyTenancyRenewal(db, tenancy, {
    mode: body.mode || "renew",
    newEndDate: body.newEndDate,
    newRent: body.newRent,
    effectiveDate: body.effectiveDate,
    notes: body.notes,
  });

  writeDB(db);
  return apiJson({ tenancy });
}
