import { apiError, apiOptions, apiPdf, requireAuth } from "@/lib/api";
import { readDB } from "@/lib/db";
import { generateInspectionReportPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const inspectionId = url.searchParams.get("inspectionId");
  if (!inspectionId) return apiError("inspectionId query parameter is required", 400);

  if (!db.inspections.some((i) => i.id === inspectionId)) {
    return apiError("Inspection not found", 404);
  }

  const bytes = await generateInspectionReportPdf(db, inspectionId);
  return apiPdf(bytes, `inspection-${inspectionId.slice(0, 8)}.pdf`);
}
