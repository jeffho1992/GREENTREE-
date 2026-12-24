import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB } from "@/lib/db";
import { getPendingReminders, isSmtpConfigured, runDueReminders, sendTestEmail } from "@/lib/reminders";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const pending = getPendingReminders(db);
  return apiJson({
    smtpConfigured: isSmtpConfigured(db.settings),
    remindersEnabled: db.settings.reminders.enabled,
    pending,
    logs: db.reminderLogs.slice(0, 50),
  });
}

export async function POST(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => ({}))) as {
    action?: "run" | "test";
    recipient?: string;
    ids?: string[];
    force?: boolean;
  };

  if (body.action === "test") {
    const to = body.recipient?.trim() || db.settings.landlord.email?.trim();
    if (!to) return apiError("recipient email is required", 400);
    const log = await sendTestEmail(db, to);
    return apiJson({ log }, log.status === "sent" ? 200 : 500);
  }

  const result = await runDueReminders(db, { force: Boolean(body.force), ids: body.ids });
  return apiJson(result);
}
