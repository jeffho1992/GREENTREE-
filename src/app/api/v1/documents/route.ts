import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { daysUntil, getProperty, newId, readDB, today, writeDB } from "@/lib/db";
import type { DocType, DocumentRec } from "@/lib/types";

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
  const type = url.searchParams.get("type");

  let docs = db.documents.map((d) => ({
    ...d,
    propertyName: getProperty(db, d.propertyId)?.name ?? "—",
    daysUntilExpiry: d.expiryDate ? daysUntil(d.expiryDate) : null,
    fileUrl: d.fileName ? `/files/${d.fileName}` : null,
  }));

  if (propertyId) docs = docs.filter((d) => d.propertyId === propertyId);
  if (type) docs = docs.filter((d) => d.type === type);

  docs.sort((a, b) => (a.expiryDate ?? "9999").localeCompare(b.expiryDate ?? "9999"));
  return apiJson({ documents: docs });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<DocumentRec> | null;
  if (!body || !body.propertyId || !body.name?.trim()) {
    return apiError("propertyId and name are required", 400);
  }

  const doc: DocumentRec = {
    id: newId(),
    propertyId: body.propertyId,
    tenancyId: body.tenancyId || undefined,
    type: (body.type ?? "other") as DocType,
    name: body.name.trim(),
    issueDate: body.issueDate || undefined,
    expiryDate: body.expiryDate || undefined,
    notes: body.notes?.trim() || undefined,
    createdAt: today(),
  };

  db.documents.push(doc);
  writeDB(db);
  return apiJson({ document: doc }, 201);
}
