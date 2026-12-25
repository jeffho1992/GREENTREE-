import { apiJson, apiOptions, requireAuth } from "@/lib/api";
import { buildDataReport, buildFinanceReport } from "@/lib/analytics";
import { readDB } from "@/lib/db";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const from = url.searchParams.get("from") || undefined;
  const to = url.searchParams.get("to") || undefined;

  const financeReport = buildFinanceReport(db, { from, to });
  const dataReport = buildDataReport(db);

  return apiJson({ financeReport, dataReport });
}
