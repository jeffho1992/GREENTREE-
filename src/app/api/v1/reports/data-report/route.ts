import { apiJson, apiOptions, apiPdf, CORS_HEADERS, requireAuth } from "@/lib/api";
import { buildDataReport, dataReportToCsv } from "@/lib/analytics";
import { readDB } from "@/lib/db";
import { generateDataReportPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const format = url.searchParams.get("format") || "pdf";
  const report = buildDataReport(db);

  if (format === "json") {
    return apiJson(report);
  }
  if (format === "csv") {
    const csv = dataReportToCsv(report);
    return new Response(csv, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="greentree-data-report-${report.asOf}.csv"`,
      },
    });
  }

  const bytes = await generateDataReportPdf(db);
  return apiPdf(bytes, `greentree-data-report-${report.asOf}.pdf`);
}
