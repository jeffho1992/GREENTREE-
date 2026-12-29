import Link from "next/link";
import { Badge, Card, StatCard, Table, inputCls } from "@/components/ui";
import { markRentPaid, unmarkRentPaid } from "@/lib/actions";
import { fmtGBP, getProperty, outstandingAmount, readDB, today } from "@/lib/db";
import { paymentStatus, type RentStatus } from "@/lib/rent";
import { getT, type Dict } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const statusColor: Record<RentStatus, "green" | "amber" | "red" | "blue" | "zinc"> = {
  paid: "green",
  partial: "amber",
  overdue: "red",
  due: "blue",
  upcoming: "zinc",
};

const order: Record<RentStatus, number> = { overdue: 0, partial: 1, due: 2, upcoming: 3, paid: 4 };

export default async function RentPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const t = await getT();
  const db = readDB();
  const sp = await searchParams;
  const statusFilter = sp.status || "all";
  const propertyFilter = sp.propertyId || "";

  const allRows = db.rentPayments
    .map((p) => ({ p, status: paymentStatus(p), tenancy: db.tenancies.find((x) => x.id === p.tenancyId) }))
    .sort((a, b) => order[a.status] - order[b.status] || a.p.dueDate.localeCompare(b.p.dueDate));

  const rows = allRows.filter((r) => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (propertyFilter && r.tenancy?.propertyId !== propertyFilter) return false;
    return true;
  });

  const outstanding = rows.reduce((s, r) => s + outstandingAmount(r.p), 0);
  const collected = rows.reduce((s, r) => s + (r.p.paidDate ? (r.p.paidAmount ?? r.p.amount) : 0), 0);
  const overdueCount = rows.filter((r) => r.status === "overdue").length;
  const partialCount = rows.filter((r) => r.status === "partial").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.rent.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Track rent schedules, partial payments, arrears, and payment methods
          </p>
        </div>
        <Link
          href="/reports"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
        >
          {t.tenancy.statementPdf}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t.rent.totalCollected} value={fmtGBP(collected)} tone="positive" />
        <StatCard label={t.rent.totalDue} value={fmtGBP(outstanding)} tone={outstanding > 0 ? "danger" : "positive"} />
        <StatCard label={t.rent.overdue} value={String(overdueCount)} tone={overdueCount > 0 ? "danger" : "neutral"} />
        <StatCard label={t.rent.partial} value={String(partialCount)} tone={partialCount > 0 ? "warning" : "neutral"} />
      </div>

      <form method="GET" className="flex flex-wrap items-center gap-2">
        <select name="status" defaultValue={statusFilter} className={`${inputCls} w-auto py-1.5 text-xs`}>
          <option value="all">{t.common.all}</option>
          <option value="overdue">{t.rent.overdue}</option>
          <option value="partial">{t.rent.partial}</option>
          <option value="due">{t.rent.due}</option>
          <option value="upcoming">{t.rent.upcoming}</option>
          <option value="paid">{t.rent.paid}</option>
        </select>
        <select name="propertyId" defaultValue={propertyFilter} className={`${inputCls} w-auto py-1.5 text-xs`}>
          <option value="">{t.common.all} ({t.property.title})</option>
          {db.properties.map((prop) => (
            <option key={prop.id} value={prop.id}>
              {prop.name}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800">
          {t.common.filter}
        </button>
        {(statusFilter !== "all" || propertyFilter) && (
          <Link href="/rent" className="text-xs font-medium text-zinc-500 hover:underline">
            {t.common.reset}
          </Link>
        )}
      </form>

      <Card title={`Ledger (${rows.length})`}>
        {rows.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.rent.empty}</p>
        ) : (
          <Table head={[t.tenancy.property, t.common.dueDate, t.common.amount, t.common.status, t.common.actions]}>
            {rows.map(({ p, status, tenancy }) => (
              <tr key={p.id} className="align-top">
                <td className="px-3.5 py-2.5">
                  {tenancy && (
                    <Link href={`/tenancies/${tenancy.id}`} className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
                      {getProperty(db, tenancy.propertyId)?.name ?? "?"}
                    </Link>
                  )}
                </td>
                <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{p.dueDate}</td>
                <td className="tabular-nums px-3.5 py-2.5 font-medium">{fmtGBP(p.amount)}</td>
                <td className="px-3.5 py-2.5">
                  <Badge color={statusColor[status]}>{t.rent[status]}</Badge>
                </td>
                <td className="px-3.5 py-2.5">
                  {p.paidDate ? (
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <span className="tabular-nums text-zinc-700 dark:text-zinc-300">
                        {p.paidDate} · {fmtGBP(p.paidAmount ?? p.amount)} · {p.method ?? ""}
                      </span>
                      <form action={unmarkRentPaid}>
                        <input type="hidden" name="id" value={p.id} />
                        <button type="submit" className="font-medium text-zinc-500 hover:underline">
                          {t.rent.unmark}
                        </button>
                      </form>
                    </div>
                  ) : (
                    <RentPayForm id={p.id} amount={p.amount} t={t} />
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

function RentPayForm({ id, amount, t }: { id: string; amount: number; t: Dict }) {
  return (
    <form action={markRentPaid} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <input name="paidDate" type="date" defaultValue={today()} className={`${inputCls} w-36 py-1 text-xs`} />
      <input name="paidAmount" type="number" step="0.01" min={0} defaultValue={amount} className={`${inputCls} w-24 py-1 text-xs`} />
      <select name="method" defaultValue="bank" className={`${inputCls} w-auto py-1 text-xs`}>
        <option value="bank">{t.rent.methodBank}</option>
        <option value="standing">{t.rent.methodStanding}</option>
        <option value="cash">{t.rent.methodCash}</option>
        <option value="other">{t.rent.methodOther}</option>
      </select>
      <button type="submit" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800">
        {t.rent.markPaid}
      </button>
    </form>
  );
}
