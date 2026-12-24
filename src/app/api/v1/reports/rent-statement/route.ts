import { apiError, apiJson, apiOptions, apiPdf, requireAuth } from "@/lib/api";
import { getProperty, outstandingAmount, paymentsForTenancy, readDB } from "@/lib/db";
import { generateRentStatementPdf } from "@/lib/pdf";
import { paymentStatus } from "@/lib/rent";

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

  const from = url.searchParams.get("from") || undefined;
  const to = url.searchParams.get("to") || undefined;
  const format = url.searchParams.get("format") || "pdf";

  if (format === "json") {
    let payments = paymentsForTenancy(db, tenancyId);
    if (from) payments = payments.filter((p) => p.dueDate >= from);
    if (to) payments = payments.filter((p) => p.dueDate <= to);
    const totalBilled = Number(payments.reduce((s, p) => s + p.amount, 0).toFixed(2));
    const totalPaid = Number(
      payments.reduce((s, p) => s + (p.paidDate ? (p.paidAmount ?? p.amount) : 0), 0).toFixed(2)
    );
    const balanceDue = Number(payments.reduce((s, p) => s + outstandingAmount(p), 0).toFixed(2));
    return apiJson({
      tenancyId,
      propertyName: getProperty(db, tenancy.propertyId)?.name ?? "—",
      from: from ?? null,
      to: to ?? null,
      summary: { totalBilled, totalPaid, balanceDue },
      payments: payments.map((p) => ({ ...p, status: paymentStatus(p), outstanding: outstandingAmount(p) })),
    });
  }

  const prop = getProperty(db, tenancy.propertyId);
  const slug = (prop?.name || "property").replace(/[^a-zA-Z0-9_-]+/g, "_");
  const bytes = await generateRentStatementPdf(db, tenancyId, { from, to });
  return apiPdf(bytes, `Rent_Statement_${slug}.pdf`);
}
