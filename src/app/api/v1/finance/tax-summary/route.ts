import { apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB } from "@/lib/db";
import { computeTaxYearSummary, currentUkTaxYearStart } from "@/lib/uk";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const yrParam = Number(url.searchParams.get("taxYearStart"));
  const taxYearStart = Number.isFinite(yrParam) && yrParam > 2000 ? yrParam : currentUkTaxYearStart();

  return apiJson({ summary: computeTaxYearSummary(db, taxYearStart) });
}
