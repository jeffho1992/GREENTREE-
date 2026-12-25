import { apiJson, apiOptions, apiPdf, CORS_HEADERS, requireAuth } from "@/lib/api";
import { buildFinanceReport, financeReportToCsv } from "@/lib/analytics";
import { readDB } from "@/lib/db";
import { generateFinanceReportPdf } from "@/lib/pdf";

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
  const format = url.searchParams.get("format") || "pdf";

  const report = buildFinanceReport(db, { from, to });

  if (format === "json") {
    return apiJson(report);
  }
  if (format === "csv") {
    const csv = financeReportToCsv(report);
    return new Response(csv, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="greentree-finance-report-${report.from}-to-${report.to}.csv"`,
      },
    });
  }

  const bytes = await generateFinanceReportPdf(db, { from, to });
  return apiPdf(bytes, `greentree-finance-report-${report.from}-to-${report.to}.pdf`);
}
