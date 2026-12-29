import Link from "next/link";
import { Badge, Card, StatCard, Table, inputCls } from "@/components/ui";
import { sendAllRemindersAction, sendSingleReminderAction, sendTestEmailAction } from "@/lib/actions";
import { readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { getPendingReminders, isSmtpConfigured } from "@/lib/reminders";
import type { ReminderType } from "@/lib/types";

export const dynamic = "force-dynamic";

const typeBadgeColor: Record<ReminderType, "red" | "amber" | "blue" | "zinc"> = {
  rent_overdue: "red",
  doc_expired: "red",
  rent_due: "blue",
  doc_expiring: "amber",
  move_in_pack: "blue",
  test: "zinc",
};

export default async function RemindersPage() {
  const t = await getT();
  const db = readDB();
  const smtpReady = isSmtpConfigured(db.settings);
  const pending = getPendingReminders(db);
  const unsentCount = pending.filter((c) => !c.alreadySentRecently).length;
  const sentLogs = db.reminderLogs.filter((l) => l.status === "sent").length;
  const failedLogs = db.reminderLogs.filter((l) => l.status === "failed").length;

  const typeLabel = (type: ReminderType) =>
    ({
      rent_due: t.reminders.rentDue,
      rent_overdue: t.reminders.rentOverdue,
      doc_expiring: t.reminders.docExpiring,
      doc_expired: t.reminders.docExpired,
      move_in_pack: "Move-in Pack",
      test: t.reminders.test,
    })[type];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.reminders.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t.reminders.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {pending.length > 0 && smtpReady && (
            <form action={sendAllRemindersAction}>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
              >
                {t.reminders.runAll} ({unsentCount})
              </button>
            </form>
          )}
          <Link
            href="/settings"
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {t.nav.settings}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Email Provider" value={smtpReady ? "Ready" : "Not Set"} tone={smtpReady ? "positive" : "warning"} />
        <StatCard label="Pending Queue" value={String(unsentCount)} tone={unsentCount > 0 ? "warning" : "positive"} />
        <StatCard label="Total Sent" value={String(sentLogs)} tone="positive" />
        <StatCard label="Failed" value={String(failedLogs)} tone={failedLogs > 0 ? "danger" : "neutral"} />
      </div>

      {!smtpReady && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          {t.reminders.smtpNotConfigured}{" "}
          <Link href="/settings" className="font-semibold underline">
            {t.nav.settings} →
          </Link>
        </div>
      )}

      <Card title={t.reminders.sendTest}>
        <form action={sendTestEmailAction} className="flex flex-wrap items-center gap-2.5">
          <input
            name="recipient"
            type="email"
            required
            placeholder="landlord@example.com"
            defaultValue={db.settings.landlord.email || ""}
            className={`${inputCls} w-72`}
          />
          <button
            type="submit"
            disabled={!smtpReady}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {t.reminders.sendTest}
          </button>
        </form>
        <p className="mt-2 text-xs text-zinc-500">{t.reminders.cronHint}</p>
      </Card>

      <Card title={`${t.reminders.pending} (${pending.length})`}>
        {pending.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.reminders.noPending}</p>
        ) : (
          <Table head={[t.common.status, t.tenancy.property, t.tenant.email, t.common.dueDate, t.common.actions]}>
            {pending.map((c) => (
              <tr key={c.id}>
                <td className="px-3.5 py-2.5">
                  <Badge color={typeBadgeColor[c.type]}>{typeLabel(c.type)}</Badge>
                </td>
                <td className="px-3.5 py-2.5">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100">{c.propertyName}</div>
                  <div className="text-xs text-zinc-500">{c.subject}</div>
                </td>
                <td className="px-3.5 py-2.5 text-sm">{c.recipient}</td>
                <td className="tabular-nums px-3.5 py-2.5 text-sm text-zinc-600 dark:text-zinc-400">{c.dueDate}</td>
                <td className="px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <form action={sendSingleReminderAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <button
                        type="submit"
                        disabled={!smtpReady}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        {t.reminders.sendNow}
                      </button>
                    </form>
                    {c.alreadySentRecently && <Badge color="zinc">{t.reminders.alreadySentToday}</Badge>}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card title={t.reminders.history}>
        {db.reminderLogs.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.reminders.noHistory}</p>
        ) : (
          <Table head={[t.common.date, t.common.status, t.tenant.email, t.common.name]}>
            {db.reminderLogs.slice(0, 30).map((log) => (
              <tr key={log.id}>
                <td className="tabular-nums px-3.5 py-2.5 text-xs text-zinc-500">{log.sentAt.replace("T", " ").slice(0, 19)}</td>
                <td className="px-3.5 py-2.5">
                  <Badge color={log.status === "sent" ? "green" : "red"}>
                    {log.status === "sent" ? t.reminders.sent : t.reminders.failed}
                  </Badge>
                </td>
                <td className="px-3.5 py-2.5 text-sm">{log.recipient}</td>
                <td className="px-3.5 py-2.5 text-sm">
                  <div>{log.subject}</div>
                  {log.error && <div className="text-xs text-red-600 dark:text-red-400">{log.error}</div>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
