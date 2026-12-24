import { apiError, apiOptions, apiPdf, requireAuth } from "@/lib/api";
import { getProperty, readDB } from "@/lib/db";
import { generateTenancyAgreementPdf } from "@/lib/pdf";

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

  const prop = getProperty(db, tenancy.propertyId);
  const slug = (prop?.name || "property").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const bytes = await generateTenancyAgreementPdf(db, tenancyId);
  return apiPdf(bytes, `Tenancy_Agreement_${slug}.pdf`);
}
