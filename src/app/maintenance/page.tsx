import { Badge, Card, StatCard, inputCls } from "@/components/ui";
import { fmtGBP, getProperty, readDB, today } from "@/lib/db";
import { getT } from "@/lib/i18n";
import {
  createMaintenanceTicket,
  deleteMaintenanceTicket,
  updateMaintenanceTicketStatus,
} from "@/lib/actions";

export const dynamic = "force-dynamic";

const CATEGORIES = [
  "plumbing",
  "electrical",
  "heating",
  "appliances",
  "structural",
  "damp_mould",
  "garden",
  "other",
] as const;

const PRIORITIES = ["low", "medium", "high", "emergency"] as const;
const STATUSES = ["open", "quoted", "in_progress", "resolved"] as const;

export default async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; propertyId?: string }>;
}) {
  const { status: filterStatus, propertyId: filterProp } = await searchParams;
  const db = readDB();
  const t = await getT();

  const tickets = db.maintenanceTickets
    .filter((m) => (!filterStatus || m.status === filterStatus) && (!filterProp || m.propertyId === filterProp))
    .sort((a, b) => b.reportedDate.localeCompare(a.reportedDate));

  const openCount = db.maintenanceTickets.filter((m) => m.status !== "resolved").length;
  const emergencyCount = db.maintenanceTickets.filter(
    (m) => m.status !== "resolved" && (m.priority === "emergency" || m.priority === "high")
  ).length;
  const totalActual = db.maintenanceTickets.reduce((s, m) => s + (m.actualCost ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.maintenance.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Track repairs, contractors, quotes, and auto-post resolved costs to property expenses
          </p>
        </div>
        <form className="flex flex-wrap gap-2" method="get">
          <select name="status" defaultValue={filterStatus ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">{t.common.all} ({t.common.status})</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace("_", " ")}
              </option>
            ))}
          </select>
          <select name="propertyId" defaultValue={filterProp ?? ""} className={`${inputCls} w-auto py-1.5 text-xs`}>
            <option value="">{t.common.all} ({t.property.title})</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {t.common.filter}
          </button>
        </form>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Open Tickets" value={String(openCount)} tone={openCount > 0 ? "warning" : "positive"} />
        <StatCard label="High / Emergency" value={String(emergencyCount)} tone={emergencyCount > 0 ? "danger" : "neutral"} />
        <StatCard label="Recorded Repair Spend" value={fmtGBP(totalActual)} />
      </div>

      <Card title={t.maintenance.add}>
        <form action={createMaintenanceTicket} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <select name="propertyId" required className={inputCls}>
            <option value="">{t.tenancy.selectProperty}</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input name="title" required placeholder="Issue title (e.g. Boiler leak)" className={inputCls} />
          <div className="flex gap-2">
            <select name="category" defaultValue="plumbing" className={`${inputCls} w-1/2`}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace("_", " ")}
                </option>
              ))}
            </select>
            <select name="priority" defaultValue="medium" className={`${inputCls} w-1/2`}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <input name="contractorName" placeholder={t.maintenance.contractor} className={inputCls} />
          <input name="contractorPhone" placeholder="Contractor phone" className={inputCls} />
          <div className="flex gap-2">
            <input name="estimatedCost" type="number" step="0.01" placeholder={`${t.maintenance.estimatedCost} (£)`} className={`${inputCls} w-1/2`} />
            <input name="reportedDate" type="date" defaultValue={today()} className={`${inputCls} w-1/2`} />
          </div>
          <input name="description" placeholder="Details / tenant report notes" className={`${inputCls} md:col-span-2`} />
          <button
            type="submit"
            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
          >
            {t.common.add}
          </button>
        </form>
      </Card>

      <Card title={`Tickets (${tickets.length})`}>
        {tickets.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.maintenance.empty}</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {tickets.map((m) => {
              const prop = getProperty(db, m.propertyId);
              const prioColor = m.priority === "emergency" ? "red" : m.priority === "high" ? "amber" : "zinc";
              const statusColor = m.status === "resolved" ? "green" : m.status === "in_progress" ? "blue" : "amber";
              return (
                <div key={m.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-zinc-900 dark:text-zinc-100">{m.title}</span>
                      <Badge color={prioColor}>{m.priority}</Badge>
                      <Badge color={statusColor}>{m.status.replace("_", " ")}</Badge>
                      <span className="text-xs text-zinc-500">{m.category.replace("_", " ")}</span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {prop?.name ?? "—"} · Reported {m.reportedDate}
                      {m.contractorName ? ` · ${m.contractorName}${m.contractorPhone ? ` (${m.contractorPhone})` : ""}` : ""}
                      {m.estimatedCost ? ` · Est ${fmtGBP(m.estimatedCost)}` : ""}
                      {m.actualCost ? ` · Actual ${fmtGBP(m.actualCost)}` : ""}
                    </p>
                    {m.description && <p className="text-xs text-zinc-500">{m.description}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <form action={updateMaintenanceTicketStatus} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={m.id} />
                      <select name="status" defaultValue={m.status} className={`${inputCls} w-auto py-1 text-xs`}>
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s.replace("_", " ")}
                          </option>
                        ))}
                      </select>
                      <input
                        name="actualCost"
                        type="number"
                        step="0.01"
                        defaultValue={m.actualCost ?? ""}
                        placeholder="Actual £"
                        className={`${inputCls} w-24 py-1 text-xs`}
                      />
                      <label className="flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                        <input type="checkbox" name="recordExpense" defaultChecked={!m.linkedExpenseId} className="accent-emerald-700" />
                        Expense
                      </label>
                      <button
                        type="submit"
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        {t.common.save}
                      </button>
                    </form>
                    <form action={deleteMaintenanceTicket}>
                      <input type="hidden" name="id" value={m.id} />
                      <button
                        type="submit"
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400"
                      >
                        {t.common.delete}
                      </button>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
