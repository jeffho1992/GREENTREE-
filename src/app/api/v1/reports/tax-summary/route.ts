import { apiOptions, apiPdf, CORS_HEADERS, requireAuth } from "@/lib/api";
import { readDB } from "@/lib/db";
import { generateTaxSummaryCsv, generateTaxSummaryPdf } from "@/lib/pdf";
import { currentUkTaxYearStart } from "@/lib/uk";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const yrParam = Number(url.searchParams.get("taxYearStart"));
  const taxYearStart = Number.isFinite(yrParam) && yrParam > 2000 ? yrParam : currentUkTaxYearStart();
  const format = url.searchParams.get("format") || "pdf";

  if (format === "csv") {
    const csv = generateTaxSummaryCsv(db, taxYearStart);
    return new Response(csv, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="greentree-uk-tax-${taxYearStart}-${taxYearStart + 1}.csv"`,
      },
    });
  }

  const bytes = await generateTaxSummaryPdf(db, taxYearStart);
  return apiPdf(bytes, `greentree-uk-tax-${taxYearStart}-${taxYearStart + 1}.pdf`);
}
