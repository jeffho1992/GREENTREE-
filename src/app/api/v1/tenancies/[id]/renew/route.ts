import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { newId, readDB, today, writeDB } from "@/lib/db";
import { generateSchedule } from "@/lib/rent";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const tenancy = db.tenancies.find((t) => t.id === id);
  if (!tenancy) return apiError("Tenancy not found", 404);

  const body = (await req.json().catch(() => null)) as {
    mode?: "renew" | "periodic" | "section13";
    newEndDate?: string;
    newRent?: number;
    effectiveDate?: string;
    notes?: string;
  } | null;

  if (!body) return apiError("Invalid JSON body", 400);

  const effectiveDate = body.effectiveDate || today();
  const prevRent = tenancy.rentAmount;
  const nextRent = body.newRent && body.newRent > 0 ? Number(body.newRent) : prevRent;

  if (body.mode === "periodic") {
    tenancy.isPeriodic = true;
    tenancy.endDate = undefined;
  } else if (body.mode === "renew" && body.newEndDate) {
    tenancy.isPeriodic = false;
    tenancy.endDate = body.newEndDate;
    tenancy.status = "active";
  }

  if (nextRent !== prevRent) {
    tenancy.rentReviews = tenancy.rentReviews ?? [];
    tenancy.rentReviews.push({
      id: newId(),
      previousRent: prevRent,
      newRent: nextRent,
      effectiveDate,
      noticeServedDate: today(),
      method: body.mode === "section13" ? "section13" : body.mode === "renew" ? "renewal" : "agreement",
      notes: body.notes?.trim() || undefined,
    });
    tenancy.rentAmount = nextRent;
    // Update unpaid future rent payments from effectiveDate onwards
    for (const p of db.rentPayments) {
      if (p.tenancyId === tenancy.id && !p.paidDate && p.dueDate >= effectiveDate) {
        p.amount = nextRent;
      }
    }
  }

  // Ensure future rent schedule covers next 12 months
  const existing = db.rentPayments.filter((p) => p.tenancyId === tenancy.id);
  const lastDue = existing.map((p) => p.dueDate).sort().at(-1);
  if (body.mode === "renew" || body.mode === "periodic") {
    const startFrom = lastDue && lastDue > effectiveDate ? lastDue : effectiveDate;
    const extra = generateSchedule(tenancy, startFrom, 12).filter(
      (s) => !existing.some((e) => e.dueDate === s.dueDate)
    );
    db.rentPayments.push(...extra);
  }

  writeDB(db);
  return apiJson({ tenancy });
}
