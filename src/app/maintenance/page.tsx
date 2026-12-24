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
  const totalActual = db.maintenanceTickets.reduce((s, m) => s + (m.actualCost ?? 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.maintenance.title}</h1>
          <p className="text-sm text-neutral-500">
            {openCount} open · Total recorded repair cost: {fmtGBP(totalActual)}
          </p>
        </div>
        <form className="flex flex-wrap gap-2" method="get">
          <select name="status" defaultValue={filterStatus ?? ""} className="rounded border px-2.5 py-1.5 text-sm">
            <option value="">{t.common.all} ({t.common.status})</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s.replace("_", " ")}
              </option>
            ))}
          </select>
          <select name="propertyId" defaultValue={filterProp ?? ""} className="rounded border px-2.5 py-1.5 text-sm">
            <option value="">{t.common.all} ({t.property.title})</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded border bg-white px-3 py-1.5 text-sm hover:bg-neutral-50">
            {t.common.filter}
          </button>
        </form>
      </div>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">{t.maintenance.add}</h2>
        <form action={createMaintenanceTicket} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <select name="propertyId" required className="rounded border px-2.5 py-1.5 text-sm">
            <option value="">{t.tenancy.selectProperty}</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input name="title" required placeholder="Issue title (e.g. Boiler leak)" className="rounded border px-2.5 py-1.5 text-sm" />
          <div className="flex gap-2">
            <select name="category" defaultValue="plumbing" className="w-1/2 rounded border px-2 py-1.5 text-sm">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace("_", " ")}
                </option>
              ))}
            </select>
            <select name="priority" defaultValue="medium" className="w-1/2 rounded border px-2 py-1.5 text-sm">
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <input name="contractorName" placeholder={t.maintenance.contractor} className="rounded border px-2.5 py-1.5 text-sm" />
          <input name="contractorPhone" placeholder="Contractor phone" className="rounded border px-2.5 py-1.5 text-sm" />
          <div className="flex gap-2">
            <input name="estimatedCost" type="number" step="0.01" placeholder={`${t.maintenance.estimatedCost} (£)`} className="w-1/2 rounded border px-2.5 py-1.5 text-sm" />
            <input name="reportedDate" type="date" defaultValue={today()} className="w-1/2 rounded border px-2.5 py-1.5 text-sm" />
          </div>
          <input name="description" placeholder="Details / tenant report notes" className="rounded border px-2.5 py-1.5 text-sm md:col-span-2" />
          <button type="submit" className="rounded bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800">
            {t.common.add}
          </button>
        </form>
      </section>

      <section className="rounded-lg border bg-white">
        {tickets.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">{t.maintenance.empty}</p>
        ) : (
          <div className="divide-y">
            {tickets.map((m) => {
              const prop = getProperty(db, m.propertyId);
              const prioColor =
                m.priority === "emergency"
                  ? "bg-red-100 text-red-800"
                  : m.priority === "high"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-neutral-100 text-neutral-700";
              return (
                <div key={m.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{m.title}</span>
                      <span className={`rounded px-2 py-0.5 text-xs font-medium ${prioColor}`}>{m.priority}</span>
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">
                        {m.status.replace("_", " ")}
                      </span>
                      <span className="text-xs text-neutral-500">{m.category.replace("_", " ")}</span>
                    </div>
                    <p className="text-sm text-neutral-600">
                      {prop?.name ?? "—"} · Reported {m.reportedDate}
                      {m.contractorName ? ` · ${m.contractorName}${m.contractorPhone ? ` (${m.contractorPhone})` : ""}` : ""}
                      {m.estimatedCost ? ` · Est ${fmtGBP(m.estimatedCost)}` : ""}
                      {m.actualCost ? ` · Actual ${fmtGBP(m.actualCost)}` : ""}
                    </p>
                    {m.description && <p className="text-xs text-neutral-500">{m.description}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <form action={updateMaintenanceTicketStatus} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={m.id} />
                      <select name="status" defaultValue={m.status} className="rounded border px-2 py-1 text-xs">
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
                        className="w-24 rounded border px-2 py-1 text-xs"
                      />
                      <label className="flex items-center gap-1 text-xs text-neutral-600">
                        <input type="checkbox" name="recordExpense" defaultChecked={!m.linkedExpenseId} />
                        Expense
                      </label>
                      <button type="submit" className="rounded bg-emerald-700 px-2.5 py-1 text-xs text-white hover:bg-emerald-800">
                        {t.common.save}
                      </button>
                    </form>
                    <form action={deleteMaintenanceTicket}>
                      <input type="hidden" name="id" value={m.id} />
                      <button type="submit" className="rounded border px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                        {t.common.delete}
                      </button>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
