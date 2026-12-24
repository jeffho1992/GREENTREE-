import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, Table, TextInput, SelectInput } from "@/components/ui";
import ConfirmButton from "@/components/ConfirmButton";
import { endTenancy, extendSchedule, markRentPaid, unmarkRentPaid } from "@/lib/actions";
import { fmtGBP, getProperty, getTenant, paymentsForTenancy, readDB, today } from "@/lib/db";
import { paymentStatus } from "@/lib/rent";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const statusColor = { paid: "green", partial: "amber", overdue: "red", due: "blue", upcoming: "zinc" } as const;

export default async function TenancyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const db = readDB();
  const ten = db.tenancies.find((x) => x.id === id);
  if (!ten) notFound();

  const prop = getProperty(db, ten.propertyId);
  const payments = paymentsForTenancy(db, id);
  const statusKey = (s: string) => `status${s[0].toUpperCase()}${s.slice(1)}` as "statusActive";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{prop?.name ?? "?"}</h1>
          <p className="text-sm text-zinc-500">
            {ten.startDate} → {ten.endDate ?? "…"} · {fmtGBP(ten.rentAmount)}/
            {ten.rentFrequency === "monthly" ? t.tenancy.monthly : t.tenancy.weekly} ·{" "}
            {ten.tenantIds.map((tid) => getTenant(db, tid)?.name ?? "?").join(", ") || "—"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge color={ten.status === "active" ? "green" : ten.status === "upcoming" ? "blue" : "zinc"}>
            {t.tenancy[statusKey(ten.status)]}
          </Badge>
          <Link
            href={`/tenancies/${ten.id}/edit`}
            className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {t.common.edit}
          </Link>
          <a
            href={`/api/v1/reports/tenancy-agreement?tenancyId=${ten.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md border border-green-700 px-3 py-1.5 text-sm font-medium text-green-800 hover:bg-green-50 dark:border-green-500 dark:text-green-400 dark:hover:bg-zinc-800"
          >
            {t.tenancy.agreementPdf}
          </a>
          <a
            href={`/api/v1/reports/rent-statement?tenancyId=${ten.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-md bg-green-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-800"
          >
            {t.tenancy.statementPdf}
          </a>
          {ten.status !== "ended" && (
            <form action={endTenancy}>
              <input type="hidden" name="id" value={ten.id} />
              <input type="hidden" name="endDate" value={today()} />
              <ConfirmButton message={t.common.confirmDelete}>{t.tenancy.endTenancy}</ConfirmButton>
            </form>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t.tenancy.detail}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <dt className="text-zinc-500">{t.tenancy.depositAmount}</dt>
            <dd>{ten.depositAmount ? fmtGBP(ten.depositAmount) : "—"}</dd>
            <dt className="text-zinc-500">{t.tenancy.depositScheme}</dt>
            <dd>{ten.depositScheme}</dd>
            <dt className="text-zinc-500">{t.tenancy.depositProtectedDate}</dt>
            <dd>{ten.depositProtectedDate ?? "—"}</dd>
            <dt className="text-zinc-500">{t.tenancy.howToRentGiven}</dt>
            <dd>{ten.howToRentGiven ? t.common.yes : t.common.no}</dd>
            <dt className="text-zinc-500">{t.tenancy.rightToRentChecked}</dt>
            <dd>{ten.rightToRentChecked ? t.common.yes : t.common.no}</dd>
            {ten.notes && (
              <>
                <dt className="text-zinc-500">{t.common.notes}</dt>
                <dd>{ten.notes}</dd>
              </>
            )}
          </dl>
          {prop && (
            <Link href={`/properties/${prop.id}`} className="mt-3 inline-block text-sm text-green-800 hover:underline dark:text-green-400">
              → {prop.name}
            </Link>
          )}
        </Card>

        <Card title={t.property.documents}
          actions={
            <Link href={`/documents/new?propertyId=${ten.propertyId}&tenancyId=${ten.id}`} className="text-sm text-green-800 hover:underline dark:text-green-400">
              + {t.doc.add}
            </Link>
          }
        >
          {db.documents.filter((d) => d.tenancyId === ten.id).length === 0 ? (
            <p className="text-sm text-zinc-500">{t.doc.empty}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {db.documents
                .filter((d) => d.tenancyId === ten.id)
                .map((d) => (
                  <li key={d.id}>
                    {d.fileName ? (
                      <a href={`/files/${d.fileName}`} target="_blank" className="text-green-800 hover:underline dark:text-green-400">
                        {d.name}
                      </a>
                    ) : (
                      d.name
                    )}
                    <span className="ml-2 text-xs text-zinc-500">{t.doc.types[d.type]}</span>
                  </li>
                ))}
            </ul>
          )}
        </Card>
      </div>

      <Card
        title={t.tenancy.rentSchedule}
        actions={
          ten.status !== "ended" && (
            <form action={extendSchedule}>
              <input type="hidden" name="id" value={ten.id} />
              <button type="submit" className="text-sm text-green-800 hover:underline dark:text-green-400">
                + {t.rent.extendSchedule}
              </button>
            </form>
          )
        }
      >
        {payments.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.rent.empty}</p>
        ) : (
          <Table head={[t.common.dueDate, t.common.amount, t.common.status, t.common.paidDate, t.rent.paidAmount, t.rent.method, t.common.actions]}>
            {payments.map((p) => {
              const st = paymentStatus(p);
              return (
                <tr key={p.id} className="border-b border-zinc-100 align-top dark:border-zinc-800">
                  <td className="px-3 py-2">{p.dueDate}</td>
                  <td className="px-3 py-2">{fmtGBP(p.amount)}</td>
                  <td className="px-3 py-2">
                    <Badge color={statusColor[st]}>{t.rent[st]}</Badge>
                  </td>
                  <td className="px-3 py-2" colSpan={p.paidDate ? 1 : 4}>
                    {p.paidDate ? (
                      <>
                        {p.paidDate}
                      </>
                    ) : (
                      <MarkPaidForm paymentId={p.id} amount={p.amount} t={t} />
                    )}
                  </td>
                  {p.paidDate && (
                    <>
                      <td className="px-3 py-2">{p.paidAmount !== undefined ? fmtGBP(p.paidAmount) : "—"}</td>
                      <td className="px-3 py-2">{p.method ?? "—"}</td>
                      <td className="px-3 py-2">
                        <form action={unmarkRentPaid}>
                          <input type="hidden" name="id" value={p.id} />
                          <button type="submit" className="text-sm text-zinc-500 hover:underline">
                            {t.rent.unmark}
                          </button>
                        </form>
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </div>
  );
}

function MarkPaidForm({ paymentId, amount, t }: { paymentId: string; amount: number; t: Awaited<ReturnType<typeof getT>> }) {
  return (
    <form action={markRentPaid} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={paymentId} />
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
