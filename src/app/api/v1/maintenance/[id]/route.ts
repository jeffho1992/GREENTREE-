import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { newId, readDB, today, writeDB } from "@/lib/db";
import type { MaintenanceTicket } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const ticket = db.maintenanceTickets.find((t) => t.id === id);
  if (!ticket) return apiError("Ticket not found", 404);

  const body = (await req.json().catch(() => null)) as (Partial<MaintenanceTicket> & { recordExpense?: boolean }) | null;
  if (!body) return apiError("Invalid JSON body", 400);

  if (body.title !== undefined) ticket.title = body.title.trim();
  if (body.description !== undefined) ticket.description = body.description.trim() || undefined;
  if (body.category !== undefined) ticket.category = body.category;
  if (body.priority !== undefined) ticket.priority = body.priority;
  if (body.status !== undefined) {
    ticket.status = body.status;
    if (body.status === "resolved" && !ticket.resolvedDate) {
      ticket.resolvedDate = body.resolvedDate || today();
    }
  }
  if (body.contractorName !== undefined) ticket.contractorName = body.contractorName.trim() || undefined;
  if (body.contractorPhone !== undefined) ticket.contractorPhone = body.contractorPhone.trim() || undefined;
  if (body.estimatedCost !== undefined) ticket.estimatedCost = Number(body.estimatedCost) || undefined;
  if (body.actualCost !== undefined) ticket.actualCost = Number(body.actualCost) || undefined;
  if (body.notes !== undefined) ticket.notes = body.notes.trim() || undefined;

  if (body.recordExpense && ticket.status === "resolved" && (ticket.actualCost ?? 0) > 0 && !ticket.linkedExpenseId) {
    const expId = newId();
    db.expenses.push({
      id: expId,
      propertyId: ticket.propertyId,
      tenancyId: ticket.tenancyId,
      date: ticket.resolvedDate || today(),
      category: "repairs",
      description: `Maintenance: ${ticket.title}`,
      amount: ticket.actualCost!,
      vendor: ticket.contractorName,
      allowableForTax: true,
    });
    ticket.linkedExpenseId = expId;
  }

  writeDB(db);
  return apiJson({ ticket });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const before = db.maintenanceTickets.length;
  db.maintenanceTickets = db.maintenanceTickets.filter((t) => t.id !== id);
  if (db.maintenanceTickets.length === before) return apiError("Ticket not found", 404);
  writeDB(db);
  return apiJson({ ok: true });
}
