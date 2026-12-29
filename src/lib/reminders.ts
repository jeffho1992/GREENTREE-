import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import nodemailer from "nodemailer";
import {
  daysUntil,
  fmtGBP,
  formatAddress,
  getProperty,
  getTenant,
  newId,
  outstandingAmount,
  readDB,
  today,
  writeDB,
} from "./db";
import { generateTenancyAgreementPdf } from "./pdf";
import { locales } from "./i18n";
import { paymentStatus } from "./rent";
import { readUpload } from "./storage";
import type { AppSettings, DB, ReminderLog, ReminderType, SmtpSettings } from "./types";

export interface ReminderCandidate {
  id: string;
  type: ReminderType;
  refId: string;
  propertyName: string;
  recipient: string;
  cc?: string;
  subject: string;
  text: string;
  html: string;
  dueDate: string;
  daysDelta: number;
  alreadySentRecently: boolean;
}

export function resolveSmtpConfig(settings: AppSettings): SmtpSettings {
  return {
    host: settings.smtp.host || process.env.SMTP_HOST || "",
    port: settings.smtp.port || Number(process.env.SMTP_PORT || 587),
    secure: settings.smtp.secure || process.env.SMTP_SECURE === "true",
    user: settings.smtp.user || process.env.SMTP_USER || "",
    pass: settings.smtp.pass || process.env.SMTP_PASS || "",
    from: settings.smtp.from || process.env.SMTP_FROM || settings.landlord.email || "",
  };
}

export interface EmailProviderInfo {
  provider: "ses" | "smtp" | "none";
  from: string;
  region?: string;
}

export function getEmailProviderInfo(settings: AppSettings): EmailProviderInfo {
  const sesEnabled = process.env.AWS_SES_ENABLED === "true" || Boolean(process.env.AWS_SES_FROM?.trim());
  const sesFrom =
    process.env.AWS_SES_FROM?.trim() ||
    settings.smtp.from ||
    process.env.SMTP_FROM ||
    settings.landlord.email ||
    "";
  if (sesEnabled && sesFrom) {
    return {
      provider: "ses",
      from: sesFrom,
      region: process.env.AWS_SES_REGION || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "eu-west-2",
    };
  }
  const cfg = resolveSmtpConfig(settings);
  if (cfg.host && cfg.from) {
    return { provider: "smtp", from: cfg.from };
  }
  return { provider: "none", from: "" };
}

export function isSmtpConfigured(settings: AppSettings): boolean {
  return getEmailProviderInfo(settings).provider !== "none";
}

function wasSentRecently(logs: ReminderLog[], type: ReminderType, refId: string, withinDays = 3): boolean {
  const cutoff = Date.now() - withinDays * 86400000;
  return logs.some(
    (l) => l.status === "sent" && l.type === type && l.refId === refId && new Date(l.sentAt).getTime() >= cutoff
  );
}

export function getPendingReminders(db: DB, refDate = today()): ReminderCandidate[] {
  const out: ReminderCandidate[] = [];
  const rules = db.settings.reminders;
  const landlord = db.settings.landlord;
  const landlordEmail = landlord.email?.trim() || "";

  // 1. Rent reminders (due soon + overdue/partial)
  for (const payment of db.rentPayments) {
    const tenancy = db.tenancies.find((t) => t.id === payment.tenancyId);
    if (!tenancy || tenancy.status === "ended") continue;

    const status = paymentStatus(payment, refDate);
    if (status === "paid") continue;

    const balance = outstandingAmount(payment);
    if (balance <= 0) continue;

    const delta = daysUntil(payment.dueDate, refDate);
    const prop = getProperty(db, tenancy.propertyId);
    const propName = prop?.name ?? "Property";
    const tenants = tenancy.tenantIds
      .map((id) => getTenant(db, id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const tenantEmails = tenants.map((t) => t.email?.trim()).filter((e): e is string => Boolean(e));
    const recipient = tenantEmails.length > 0 ? tenantEmails.join(", ") : landlordEmail;
    if (!recipient) continue;

    const cc = tenantEmails.length > 0 && rules.ccLandlord && landlordEmail ? landlordEmail : undefined;
    const tenantNames = tenants.map((t) => t.name).join(" & ") || "Tenant";

    if ((status === "overdue" || status === "partial") && rules.rentOverdueEnabled) {
      const daysOver = Math.abs(delta);
      const subject = `[GreenTree] Overdue Rent Reminder - ${propName} (${fmtGBP(balance)})`;
      const text = [
        `Dear ${tenantNames},`,
        "",
        `This is a reminder that rent of ${fmtGBP(balance)} for ${propName} (due on ${payment.dueDate}) is now ${daysOver} day(s) overdue.`,
        landlord.bankDetails ? `\nPayment details:\n${landlord.bankDetails}` : "",
        "",
        `If you have already made this payment, please ignore this message.`,
        "",
        `Regards,\n${landlord.name || "GreenTree Properties"}`,
      ].join("\n");
      const html = `<p>Dear ${tenantNames},</p><p>This is a reminder that rent of <strong>${fmtGBP(balance)}</strong> for <strong>${propName}</strong> (due on ${payment.dueDate}) is now <strong>${daysOver} day(s) overdue</strong>.</p>${landlord.bankDetails ? `<p><strong>Payment details:</strong><br/>${landlord.bankDetails.replace(/\n/g, "<br/>")}</p>` : ""}<p>If you have already made this payment, please ignore this message.</p><p>Regards,<br/>${landlord.name || "GreenTree Properties"}</p>`;

      out.push({
        id: `rent_overdue:${payment.id}`,
        type: "rent_overdue",
        refId: payment.id,
        propertyName: propName,
        recipient,
        cc,
        subject,
        text,
        html,
        dueDate: payment.dueDate,
        daysDelta: delta,
        alreadySentRecently: wasSentRecently(db.reminderLogs, "rent_overdue", payment.id),
      });
    } else if (delta >= 0 && delta <= rules.rentDueDaysBefore) {
      const subject = `[GreenTree] Upcoming Rent Due - ${propName} (${payment.dueDate})`;
      const text = [
        `Dear ${tenantNames},`,
        "",
        `Friendly reminder that your rent of ${fmtGBP(balance)} for ${propName} is due on ${payment.dueDate} (in ${delta} day(s)).`,
        landlord.bankDetails ? `\nPayment details:\n${landlord.bankDetails}` : "",
        "",
        `Thank you,\n${landlord.name || "GreenTree Properties"}`,
      ].join("\n");
      const html = `<p>Dear ${tenantNames},</p><p>Friendly reminder that your rent of <strong>${fmtGBP(balance)}</strong> for <strong>${propName}</strong> is due on <strong>${payment.dueDate}</strong> (in ${delta} day(s)).</p>${landlord.bankDetails ? `<p><strong>Payment details:</strong><br/>${landlord.bankDetails.replace(/\n/g, "<br/>")}</p>` : ""}<p>Thank you,<br/>${landlord.name || "GreenTree Properties"}</p>`;

      out.push({
        id: `rent_due:${payment.id}`,
        type: "rent_due",
        refId: payment.id,
        propertyName: propName,
        recipient,
        cc,
        subject,
        text,
        html,
        dueDate: payment.dueDate,
        daysDelta: delta,
        alreadySentRecently: wasSentRecently(db.reminderLogs, "rent_due", payment.id),
      });
    }
  }

  // 2. Document / Compliance expiry alerts (sent to landlord)
  if (landlordEmail) {
    for (const doc of db.documents) {
      if (!doc.expiryDate) continue;
      const delta = daysUntil(doc.expiryDate, refDate);
      if (delta > rules.docExpiryDaysBefore) continue;

      const propName = getProperty(db, doc.propertyId)?.name ?? "Property";
      const docTypeLabel = locales.en.doc.types[doc.type] ?? doc.type;
      const isExpired = delta < 0;
      const type: ReminderType = isExpired ? "doc_expired" : "doc_expiring";
      const subject = isExpired
        ? `[GreenTree] EXPIRED Certificate Alert - ${propName}: ${doc.name}`
        : `[GreenTree] Certificate Expiring Soon - ${propName}: ${doc.name}`;
      const text = isExpired
        ? `Compliance alert: "${doc.name}" (${docTypeLabel}) for ${propName} EXPIRED on ${doc.expiryDate} (${Math.abs(delta)} day(s) ago). Please renew immediately.`
        : `Compliance alert: "${doc.name}" (${docTypeLabel}) for ${propName} will expire on ${doc.expiryDate} (in ${delta} day(s)). Please arrange renewal.`;
      const html = `<p><strong>Compliance Alert — ${propName}</strong></p><p>${text}</p>`;

      out.push({
        id: `${type}:${doc.id}`,
        type,
        refId: doc.id,
        propertyName: propName,
        recipient: landlordEmail,
        subject,
        text,
        html,
        dueDate: doc.expiryDate,
        daysDelta: delta,
        alreadySentRecently: wasSentRecently(db.reminderLogs, type, doc.id, 7),
      });
    }
  }

  return out.sort((a, b) => a.daysDelta - b.daysDelta);
}

export async function sendSmtpMail(
  settings: AppSettings,
  opts: {
    to: string;
    cc?: string;
    subject: string;
    text: string;
    html: string;
    attachments?: Array<{ filename: string; content: Buffer | Uint8Array; contentType?: string }>;
  }
): Promise<void> {
  const providerInfo = getEmailProviderInfo(settings);
  const mailPayload = {
    from: providerInfo.from,
    to: opts.to,
    cc: opts.cc,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
    attachments: opts.attachments?.map((a) => ({
      filename: a.filename,
      content: Buffer.from(a.content),
      contentType: a.contentType,
    })),
  };

  if (providerInfo.provider === "ses") {
    const rawTransport = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" });
    const info = await rawTransport.sendMail(mailPayload);
    const rawData = Buffer.isBuffer(info.message) ? info.message : Buffer.from(String(info.message));
    const ses = new SESv2Client({ region: providerInfo.region });
    await ses.send(
      new SendEmailCommand({
        FromEmailAddress: providerInfo.from,
        Content: { Raw: { Data: rawData } },
      })
    );
    return;
  }

  const cfg = resolveSmtpConfig(settings);
  if (!cfg.host || !cfg.from) {
    throw new Error("Email transport is not configured (set AWS SES env vars or SMTP settings).");
  }
  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port || 587,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
  });
  await transporter.sendMail({ ...mailPayload, from: cfg.from });
}

function appendLog(db: DB, log: ReminderLog) {
  db.reminderLogs.unshift(log);
  if (db.reminderLogs.length > 200) {
    db.reminderLogs = db.reminderLogs.slice(0, 200);
  }
  writeDB(db);
}

export async function sendReminderCandidate(db: DB, c: ReminderCandidate): Promise<ReminderLog> {
  const now = new Date().toISOString();
  try {
    await sendSmtpMail(db.settings, {
      to: c.recipient,
      cc: c.cc,
      subject: c.subject,
      text: c.text,
      html: c.html,
    });
    const log: ReminderLog = {
      id: newId(),
      type: c.type,
      refId: c.refId,
      recipient: c.recipient,
      subject: c.subject,
      status: "sent",
      sentAt: now,
    };
    appendLog(db, log);
    return log;
  } catch (err) {
    const log: ReminderLog = {
      id: newId(),
      type: c.type,
      refId: c.refId,
      recipient: c.recipient,
      subject: c.subject,
      status: "failed",
      error: err instanceof Error ? err.message : String(err),
      sentAt: now,
    };
    appendLog(db, log);
    return log;
  }
}

export async function runDueReminders(
  db: DB,
  opts?: { force?: boolean; ids?: string[] }
): Promise<{ sent: number; failed: number; skipped: number; logs: ReminderLog[] }> {
  const candidates = getPendingReminders(db);
  const target = opts?.ids ? candidates.filter((c) => opts.ids!.includes(c.id)) : candidates;
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const logs: ReminderLog[] = [];

  for (const c of target) {
    if (c.alreadySentRecently && !opts?.force) {
      skipped++;
      continue;
    }
    const log = await sendReminderCandidate(db, c);
    logs.push(log);
    if (log.status === "sent") sent++;
    else failed++;
  }

  return { sent, failed, skipped, logs };
}

export async function sendTestEmail(db: DB, recipient: string): Promise<ReminderLog> {
  const now = new Date().toISOString();
  const subject = "[GreenTree] Test Email Reminder";
  const text = `Hello from GreenTree Property Management!\n\nYour SMTP configuration is working properly.\nSent at: ${now}`;
  const html = `<p>Hello from <strong>GreenTree Property Management</strong>!</p><p>Your SMTP configuration is working properly.</p><p><small>Sent at: ${now}</small></p>`;
  try {
    await sendSmtpMail(db.settings, { to: recipient, subject, text, html });
    const log: ReminderLog = { id: newId(), type: "test", recipient, subject, status: "sent", sentAt: now };
    appendLog(db, log);
    return log;
  } catch (err) {
    const log: ReminderLog = {
      id: newId(),
      type: "test",
      recipient,
      subject,
      status: "failed",
      error: err instanceof Error ? err.message : String(err),
      sentAt: now,
    };
    appendLog(db, log);
    return log;
  }
}

export async function sendMoveInPackEmail(db: DB, tenancyId: string): Promise<ReminderLog> {
  const now = new Date().toISOString();
  const tenancy = db.tenancies.find((t) => t.id === tenancyId);
  if (!tenancy) throw new Error("Tenancy not found");
  const property = getProperty(db, tenancy.propertyId);
  if (!property) throw new Error("Property not found");
  const tenants = tenancy.tenantIds.map((id) => getTenant(db, id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
  const emails = tenants.map((t) => t.email).filter((e): e is string => Boolean(e));
  const recipient = emails.join(", ");
  const subject = `[GreenTree] Move-in Compliance Pack — ${property.name}`;

  if (!recipient) {
    const log: ReminderLog = {
      id: newId(),
      type: "move_in_pack",
      refId: tenancy.id,
      recipient: "(missing tenant email)",
      subject,
      status: "failed",
      error: "No tenant email address on record.",
      sentAt: now,
    };
    appendLog(db, log);
    return log;
  }

  const astBytes = await generateTenancyAgreementPdf(db, tenancy.id);
  const attachments: Array<{ filename: string; content: Buffer | Uint8Array; contentType?: string }> = [
    { filename: `tenancy-agreement-${tenancy.id.slice(0, 8)}.pdf`, content: astBytes, contentType: "application/pdf" },
  ];

  const propertyPackTypes = new Set(["gas_safety", "epc", "eicr", "how_to_rent"]);
  const tenancyOnlyPackTypes = new Set(["deposit_certificate", "deposit_prescribed_info"]);
  const attachedNames: string[] = ["Tenancy Agreement (AST PDF)"];
  for (const doc of db.documents) {
    if (doc.propertyId !== property.id || !doc.fileName) continue;
    const isPropDoc = propertyPackTypes.has(doc.type) && (!doc.tenancyId || doc.tenancyId === tenancy.id);
    const isTenancyDepositDoc = tenancyOnlyPackTypes.has(doc.type) && doc.tenancyId === tenancy.id;
    if (!isPropDoc && !isTenancyDepositDoc) continue;
    const uploaded = await readUpload(doc.fileName);
    if (uploaded) {
      attachments.push({ filename: doc.fileName, content: uploaded.buffer, contentType: uploaded.contentType });
      attachedNames.push(`${doc.name} (${doc.type})`);
    }
  }

  const text = `Hello ${tenants.map((t) => t.name).join(" & ")},\n\nWelcome to ${property.name} (${formatAddress(property)}).\nAttached is your Move-in Compliance Pack including:\n- ${attachedNames.join("\n- ")}\n\nTenancy Start: ${tenancy.startDate}\nRent: ${fmtGBP(tenancy.rentAmount)} (${tenancy.rentFrequency})\nDeposit Scheme: ${tenancy.depositScheme}\n\nBest regards,\n${db.settings.landlord.name || "GreenTree Properties"}`;
  const html = `<p>Hello <strong>${tenants.map((t) => t.name).join(" &amp; ")}</strong>,</p><p>Welcome to <strong>${property.name}</strong> (${formatAddress(property)}).</p><p>Attached is your Move-in Compliance Pack:</p><ul>${attachedNames.map((n) => `<li>${n}</li>`).join("")}</ul><p>Tenancy Start: ${tenancy.startDate} | Rent: ${fmtGBP(tenancy.rentAmount)} (${tenancy.rentFrequency}) | Deposit Scheme: ${tenancy.depositScheme}</p>`;

  try {
    await sendSmtpMail(db.settings, {
      to: recipient,
      cc: db.settings.reminders.ccLandlord && db.settings.landlord.email ? db.settings.landlord.email : undefined,
      subject,
      text,
      html,
      attachments,
    });
    const fresh = readDB();
    const freshTenancy = fresh.tenancies.find((t) => t.id === tenancyId);
    if (freshTenancy) freshTenancy.moveInPackSentAt = now;
    const log: ReminderLog = {
      id: newId(),
      type: "move_in_pack",
      refId: tenancy.id,
      recipient,
      subject,
      status: "sent",
      sentAt: now,
    };
    appendLog(fresh, log);
    return log;
  } catch (err) {
    const fresh = readDB();
    const log: ReminderLog = {
      id: newId(),
      type: "move_in_pack",
      refId: tenancy.id,
      recipient,
      subject,
      status: "failed",
      error: err instanceof Error ? err.message : String(err),
      sentAt: now,
    };
    appendLog(fresh, log);
    return log;
  }
}
