import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB, writeDB } from "@/lib/db";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const before = db.expenses.length;
  db.expenses = db.expenses.filter((e) => e.id !== id);
  if (db.expenses.length === before) return apiError("Expense not found", 404);
  writeDB(db);
  return apiJson({ ok: true });
}
