import { apiOptions, apiPdf, requireAuth } from "@/lib/api";
import { readDB, today } from "@/lib/db";
import { generatePortfolioSummaryPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const bytes = await generatePortfolioSummaryPdf(db);
  return apiPdf(bytes, `GreenTree_Portfolio_Summary_${today()}.pdf`);
}
