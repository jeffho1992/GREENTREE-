import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB, today, writeDB } from "@/lib/db";
import { paymentStatus } from "@/lib/rent";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const { id } = await params;
  const p = db.rentPayments.find((x) => x.id === id);
  if (!p) return apiError("Rent payment not found", 404);

  const body = (await req.json().catch(() => ({}))) as {
    unmark?: boolean;
    paidDate?: string;
    paidAmount?: number;
    method?: string;
    notes?: string;
  };

  if (body.unmark) {
    delete p.paidDate;
    delete p.paidAmount;
    delete p.method;
  } else {
    p.paidDate = body.paidDate || today();
    p.paidAmount = body.paidAmount !== undefined ? Number(body.paidAmount) : p.amount;
    p.method = body.method || "bank";
    if (body.notes !== undefined) p.notes = body.notes || undefined;
  }

  writeDB(db);
  return apiJson({ payment: { ...p, status: paymentStatus(p) } });
}
