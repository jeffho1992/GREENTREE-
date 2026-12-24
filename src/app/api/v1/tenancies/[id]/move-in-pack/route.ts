import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB } from "@/lib/db";
import { sendMoveInPackEmail } from "@/lib/reminders";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  if (!db.tenancies.some((t) => t.id === id)) {
    return apiError("Tenancy not found", 404);
  }

  const log = await sendMoveInPackEmail(db, id);
  return apiJson({ log }, log.status === "sent" ? 200 : 400);
}
