import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { getProperty, newId, readDB, today, writeDB } from "@/lib/db";
import type { MaintenanceCategory, MaintenancePriority, MaintenanceStatus, MaintenanceTicket } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");
  const propertyId = url.searchParams.get("propertyId");

  const tickets = db.maintenanceTickets
    .filter((t) => (!status || t.status === status) && (!propertyId || t.propertyId === propertyId))
    .sort((a, b) => b.reportedDate.localeCompare(a.reportedDate))
    .map((t) => ({
      ...t,
      propertyName: getProperty(db, t.propertyId)?.name ?? "Unknown",
    }));

  return apiJson({ tickets });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<MaintenanceTicket> | null;
  if (!body || !body.propertyId || !body.title?.trim()) {
    return apiError("propertyId and title are required", 400);
  }
  if (!getProperty(db, body.propertyId)) {
    return apiError("Property not found", 404);
  }

  const ticket: MaintenanceTicket = {
    id: newId(),
    propertyId: body.propertyId,
    tenancyId: body.tenancyId || undefined,
    title: body.title.trim(),
    description: body.description?.trim() || undefined,
    category: (body.category as MaintenanceCategory) || "other",
    priority: (body.priority as MaintenancePriority) || "medium",
    status: (body.status as MaintenanceStatus) || "open",
    contractorName: body.contractorName?.trim() || undefined,
    contractorPhone: body.contractorPhone?.trim() || undefined,
    estimatedCost: body.estimatedCost !== undefined ? Number(body.estimatedCost) : undefined,
    actualCost: body.actualCost !== undefined ? Number(body.actualCost) : undefined,
    reportedDate: body.reportedDate || today(),
    resolvedDate: body.status === "resolved" ? body.resolvedDate || today() : undefined,
    notes: body.notes?.trim() || undefined,
  };

  db.maintenanceTickets.push(ticket);
  writeDB(db);
  return apiJson({ ticket }, 201);
}
