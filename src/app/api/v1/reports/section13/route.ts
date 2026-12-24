import { apiError, apiOptions, apiPdf, requireAuth } from "@/lib/api";
import { readDB, today } from "@/lib/db";
import { generateSection13NoticePdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const tenancyId = url.searchParams.get("tenancyId");
  if (!tenancyId) return apiError("tenancyId query parameter is required", 400);

  const tenancy = db.tenancies.find((t) => t.id === tenancyId);
  if (!tenancy) return apiError("Tenancy not found", 404);

  const newRent = Number(url.searchParams.get("newRent")) || tenancy.rentAmount;
  const effectiveDate = url.searchParams.get("effectiveDate") || today();

  const bytes = await generateSection13NoticePdf(db, tenancyId, newRent, effectiveDate);
  return apiPdf(bytes, `section13-notice-${tenancyId.slice(0, 8)}.pdf`);
}
