import { apiError, apiJson, apiOptions, requireAuth } from "@/lib/api";
import { readDB, writeDB } from "@/lib/db";
import { isSmtpConfigured } from "@/lib/reminders";
import type { AppSettings } from "@/lib/types";

export const dynamic = "force-dynamic";

export function OPTIONS() {
  return apiOptions();
}

export function GET(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  return apiJson({
    settings: {
      ...db.settings,
      smtp: {
        ...db.settings.smtp,
        pass: db.settings.smtp.pass ? "********" : "",
      },
    },
    smtpConfigured: isSmtpConfigured(db.settings),
  });
}

export async function PATCH(req: Request) {
  const db = readDB();
  const denied = requireAuth(req, db);
  if (denied) return denied;

  const body = (await req.json().catch(() => null)) as Partial<AppSettings> | null;
  if (!body) return apiError("Invalid JSON body", 400);

  if (body.landlord) {
    db.settings.landlord = { ...db.settings.landlord, ...body.landlord };
  }
  if (body.smtp) {
    const nextPass =
      body.smtp.pass === "********" || body.smtp.pass === undefined ? db.settings.smtp.pass : body.smtp.pass;
    db.settings.smtp = { ...db.settings.smtp, ...body.smtp, pass: nextPass };
  }
  if (body.reminders) {
    db.settings.reminders = { ...db.settings.reminders, ...body.reminders };
  }
  if (body.apiKey !== undefined) {
    db.settings.apiKey = body.apiKey.trim();
  }

  writeDB(db);
  return apiJson({ ok: true, smtpConfigured: isSmtpConfigured(db.settings) });
}
