import Link from "next/link";
import { Badge, Card, Table, SelectInput, TextInput } from "@/components/ui";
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.rent.title}</h1>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span>
            {t.rent.totalDue}: <strong className="text-red-600">{fmtGBP(outstanding)}</strong>
          </span>
          <span>
            {t.rent.totalCollected}: <strong className="text-green-700">{fmtGBP(collected)}</strong>
          </span>
          <Link
            href="/reports"
            className="rounded-md border border-green-700 px-3 py-1.5 text-sm font-medium text-green-800 hover:bg-green-50 dark:border-green-500 dark:text-green-400"
          >
            {t.tenancy.statementPdf}
          </Link>
        </div>
      </div>

      <form method="GET" className="flex flex-wrap items-center gap-2">
        <SelectInput name="status" defaultValue={statusFilter} className="w-40 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900">
          <option value="all">{t.common.all}</option>
          <option value="overdue">{t.rent.overdue}</option>
          <option value="partial">{t.rent.partial}</option>
          <option value="due">{t.rent.due}</option>
          <option value="upcoming">{t.rent.upcoming}</option>
          <option value="paid">{t.rent.paid}</option>
        </SelectInput>
        <SelectInput name="propertyId" defaultValue={propertyFilter} className="w-52 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900">
          <option value="">{t.common.all} ({t.property.title})</option>
          {db.properties.map((prop) => (
            <option key={prop.id} value={prop.id}>
              {prop.name}
            </option>
          ))}
        </SelectInput>
        <button type="submit" className="rounded-md bg-green-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-800">
          {t.common.filter}
        </button>
        {(statusFilter !== "all" || propertyFilter) && (
          <Link href="/rent" className="text-sm text-zinc-500 hover:underline">
            {t.common.reset}
          </Link>
        )}
      </form>

      <Card>
        {rows.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.rent.empty}</p>
        ) : (
          <Table head={[t.tenancy.property, t.common.dueDate, t.common.amount, t.common.status, t.common.actions]}>
            {rows.map(({ p, status, tenancy }) => (
              <tr key={p.id} className="border-b border-zinc-100 align-top dark:border-zinc-800">
                <td className="px-3 py-2">
                  {tenancy && (
                    <Link href={`/tenancies/${tenancy.id}`} className="text-green-800 hover:underline dark:text-green-400">
                      {getProperty(db, tenancy.propertyId)?.name ?? "?"}
                    </Link>
                  )}
                </td>
                <td className="px-3 py-2">{p.dueDate}</td>
                <td className="px-3 py-2">{fmtGBP(p.amount)}</td>
                <td className="px-3 py-2">
                  <Badge color={statusColor[status]}>{t.rent[status]}</Badge>
                </td>
                <td className="px-3 py-2">
                  {p.paidDate ? (
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <span>
                        {p.paidDate} · {fmtGBP(p.paidAmount ?? p.amount)} · {p.method ?? ""}
                      </span>
                      <form action={unmarkRentPaid}>
                        <input type="hidden" name="id" value={p.id} />
                        <button type="submit" className="text-zinc-500 hover:underline">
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
    <form action={markRentPaid} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <TextInput name="paidDate" type="date" defaultValue={today()} className="w-36 rounded-md border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900" />
      <TextInput name="paidAmount" type="number" step="0.01" min={0} defaultValue={amount} className="w-28 rounded-md border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900" />
      <SelectInput name="method" defaultValue="bank" className="rounded-md border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900">
        <option value="bank">{t.rent.methodBank}</option>
        <option value="standing">{t.rent.methodStanding}</option>
        <option value="cash">{t.rent.methodCash}</option>
        <option value="other">{t.rent.methodOther}</option>
      </SelectInput>
      <button type="submit" className="rounded-md bg-green-700 px-3 py-1 text-sm text-white hover:bg-green-800">
        {t.rent.markPaid}
      </button>
    </form>
  );
}
