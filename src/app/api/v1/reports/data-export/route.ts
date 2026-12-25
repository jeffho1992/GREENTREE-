import { apiError, apiOptions, CORS_HEADERS, requireAuth } from "@/lib/api";
import { exportDatasetCsv, type ExportDataset } from "@/lib/analytics";
import { readDB, today } from "@/lib/db";

export const dynamic = "force-dynamic";

const ALLOWED: ExportDataset[] = [
  "properties",
  "tenants",
  "tenancies",
  "rent",
  "expenses",
  "maintenance",
  "documents",
  "inspections",
];

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const dataset = url.searchParams.get("dataset") || "properties";
  const dateStr = today();

  if (dataset === "all") {
    // Redact SMTP credentials & API key from full portfolio backup
    const safeBackup = {
      ...db,
      settings: {
        ...db.settings,
        smtp: { ...db.settings.smtp, pass: "" },
        apiKey: "",
      },
    };
    return new Response(JSON.stringify(safeBackup, null, 2), {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="greentree-data-backup-${dateStr}.json"`,
      },
    });
  }

  if (!ALLOWED.includes(dataset as ExportDataset)) {
    return apiError(`Unsupported dataset: ${dataset}`, 400);
  }

  const csv = exportDatasetCsv(db, dataset as ExportDataset);
  return new Response(csv, {
    status: 200,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="greentree-${dataset}-${dateStr}.csv"`,
    },
  });
}
