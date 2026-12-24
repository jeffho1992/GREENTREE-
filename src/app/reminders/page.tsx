import Link from "next/link";
import { Badge, Card, Table, TextInput } from "@/components/ui";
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.reminders.title}</h1>
          <p className="text-sm text-zinc-500">{t.reminders.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {pending.length > 0 && smtpReady && (
            <form action={sendAllRemindersAction}>
              <button
                type="submit"
                className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
              >
                {t.reminders.runAll} ({pending.filter((c) => !c.alreadySentRecently).length})
              </button>
            </form>
          )}
          <Link
            href="/settings"
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {t.nav.settings}
          </Link>
        </div>
      </div>

      {!smtpReady && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          {t.reminders.smtpNotConfigured}{" "}
          <Link href="/settings" className="font-semibold underline">
            {t.nav.settings} →
          </Link>
        </div>
      )}

      <Card title={t.reminders.sendTest}>
        <form action={sendTestEmailAction} className="flex flex-wrap items-center gap-3">
          <TextInput
            name="recipient"
            type="email"
            required
            placeholder="landlord@example.com"
            defaultValue={db.settings.landlord.email || ""}
            className="w-72 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="submit"
            disabled={!smtpReady}
            className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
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
              <tr key={c.id} className="border-b border-zinc-100 dark:border-zinc-800">
                <td className="px-3 py-2">
                  <Badge color={typeBadgeColor[c.type]}>{typeLabel(c.type)}</Badge>
                </td>
                <td className="px-3 py-2">
                  <div className="font-medium">{c.propertyName}</div>
                  <div className="text-xs text-zinc-500">{c.subject}</div>
                </td>
                <td className="px-3 py-2 text-sm">{c.recipient}</td>
                <td className="px-3 py-2 text-sm">{c.dueDate}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <form action={sendSingleReminderAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <button
                        type="submit"
                        disabled={!smtpReady}
                        className="rounded-md bg-green-700 px-3 py-1 text-xs font-medium text-white hover:bg-green-800 disabled:opacity-50"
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
              <tr key={log.id} className="border-b border-zinc-100 dark:border-zinc-800">
                <td className="px-3 py-2 text-xs text-zinc-500">{log.sentAt.replace("T", " ").slice(0, 19)}</td>
                <td className="px-3 py-2">
                  <Badge color={log.status === "sent" ? "green" : "red"}>
                    {log.status === "sent" ? t.reminders.sent : t.reminders.failed}
                  </Badge>
                </td>
                <td className="px-3 py-2 text-sm">{log.recipient}</td>
                <td className="px-3 py-2 text-sm">
                  <div>{log.subject}</div>
                  {log.error && <div className="text-xs text-red-600">{log.error}</div>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
