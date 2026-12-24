import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { getProperty, newId, readDB, today, writeDB } from "@/lib/db";
import type { Expense, ExpenseCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const propertyId = url.searchParams.get("propertyId");
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");

  const expenses = db.expenses
    .filter(
      (e) =>
        (!propertyId || e.propertyId === propertyId) &&
        (!from || e.date >= from) &&
        (!to || e.date <= to)
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => ({
      ...e,
      propertyName: getProperty(db, e.propertyId)?.name ?? "Unknown",
    }));

  return apiJson({ expenses });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<Expense> | null;
  if (!body || !body.propertyId || !body.description?.trim() || !(Number(body.amount) > 0)) {
    return apiError("propertyId, description, and positive amount are required", 400);
  }
  if (!getProperty(db, body.propertyId)) {
    return apiError("Property not found", 404);
  }

  const expense: Expense = {
    id: newId(),
    propertyId: body.propertyId,
    tenancyId: body.tenancyId || undefined,
    date: body.date || today(),
    category: (body.category as ExpenseCategory) || "other",
    description: body.description.trim(),
    amount: Number(body.amount),
    vendor: body.vendor?.trim() || undefined,
    allowableForTax: body.allowableForTax ?? true,
    receiptRef: body.receiptRef?.trim() || undefined,
  };

  db.expenses.push(expense);
  writeDB(db);
  return apiJson({ expense }, 201);
}
