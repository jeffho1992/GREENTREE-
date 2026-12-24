import Link from "next/link";
import { Badge, Card, Table } from "@/components/ui";
import { activeTenancyForProperty, daysUntil, fmtGBP, getProperty, outstandingAmount, readDB } from "@/lib/db";
import { complianceFor, countBadItems } from "@/lib/compliance";
import { paymentStatus } from "@/lib/rent";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const t = await getT();
  const db = readDB();

  const activeTenancies = db.tenancies.filter((x) => x.status === "active");
  const monthlyRent = activeTenancies
    .filter((x) => x.rentFrequency === "monthly")
    .reduce((s, x) => s + x.rentAmount, 0);
  const weeklyRentAsMonthly = activeTenancies
    .filter((x) => x.rentFrequency === "weekly")
    .reduce((s, x) => s + (x.rentAmount * 52) / 12, 0);

  const allPayments = db.rentPayments.map((p) => ({ p, status: paymentStatus(p) }));
  const overdue = allPayments.filter((x) => x.status === "overdue" || x.status === "partial");
  const dueSoon = allPayments.filter((x) => {
    if (x.p.paidDate) return false;
    const d = daysUntil(x.p.dueDate);
    return d >= 0 && d <= 30;
  });

  const expiringDocs = db.documents.filter((d) => {
    if (!d.expiryDate) return false;
    const n = daysUntil(d.expiryDate);
    return n <= 60;
  });

  const complianceBad = db.properties
    .map((p) => ({
      property: p,
      items: complianceFor(db, p, activeTenancyForProperty(db, p.id), t),
    }))
    .map((x) => ({ ...x, bad: countBadItems(x.items) }))
    .filter((x) => x.bad > 0);

  const recent = [...db.rentPayments]
    .filter((p) => p.paidDate)
    .sort((a, b) => (b.paidDate ?? "").localeCompare(a.paidDate ?? ""))
    .slice(0, 8);

  const tenancyOf = (tid: string) => db.tenancies.find((x) => x.id === tid);
  const propName = (tid?: string) => {
    const ten = tid ? tenancyOf(tid) : undefined;
    const prop = ten ? getProperty(db, ten.propertyId) : undefined;
    return prop?.name ?? "—";
  };

  const overdueAmount = overdue.reduce((s, x) => s + outstandingAmount(x.p), 0);

  const stats = [
    { label: t.dash.totalProperties, value: String(db.properties.length) },
    { label: t.dash.activeTenancies, value: String(activeTenancies.length) },
    { label: t.dash.monthlyRent, value: fmtGBP(monthlyRent + weeklyRentAsMonthly) },
    {
      label: t.dash.overdueRent,
      value: overdue.length > 0 ? `${overdue.length} (${fmtGBP(overdueAmount)})` : "0",
      alert: overdue.length > 0,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.dash.title}</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/properties/new" className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">{t.dash.addProperty}</Link>
          <Link href="/tenants/new" className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">{t.dash.addTenant}</Link>
          <Link href="/tenancies/new" className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">{t.dash.addTenancy}</Link>
          <Link href="/reports" className="rounded-md border border-green-700 px-3 py-2 text-sm font-medium text-green-800 hover:bg-green-50 dark:border-green-500 dark:text-green-400">{t.nav.reports}</Link>
          <Link href="/reminders" className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">{t.nav.reminders}</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <div className="text-sm text-zinc-500">{s.label}</div>
            <div className={`mt-1 text-2xl font-bold ${s.alert ? "text-red-600" : ""}`}>{s.value}</div>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`${t.dash.dueSoon} / ${t.dash.overdueRent}`}>
          {dueSoon.length === 0 && overdue.length === 0 ? (
            <p className="text-sm text-zinc-500">{t.dash.noOverdue}</p>
          ) : (
            <Table head={[t.tenancy.property, t.common.dueDate, t.common.amount, t.common.status]}>
              {[...overdue, ...dueSoon]
                .sort((a, b) => a.p.dueDate.localeCompare(b.p.dueDate))
                .slice(0, 10)
                .map(({ p, status }) => (
                  <tr key={p.id} className="border-b border-zinc-100 dark:border-zinc-800">
                    <td className="px-3 py-2">{propName(p.tenancyId)}</td>
                    <td className="px-3 py-2">{p.dueDate}</td>
                    <td className="px-3 py-2">{fmtGBP(p.amount)}</td>
                    <td className="px-3 py-2">
                      <Badge color={status === "overdue" ? "red" : status === "partial" ? "amber" : "blue"}>
                        {t.rent[status as "overdue" | "partial" | "due" | "upcoming"]}
                      </Badge>
                    </td>
                  </tr>
                ))}
            </Table>
          )}
        </Card>

        <Card title={t.dash.expiringDocs}>
          {expiringDocs.length === 0 ? (
            <p className="text-sm text-zinc-500">{t.dash.noExpiring}</p>
          ) : (
            <Table head={[t.doc.property, t.doc.type, t.doc.expiryDate]}>
              {expiringDocs
                .sort((a, b) => (a.expiryDate ?? "").localeCompare(b.expiryDate ?? ""))
                .slice(0, 10)
                .map((d) => (
                  <tr key={d.id} className="border-b border-zinc-100 dark:border-zinc-800">
                    <td className="px-3 py-2">{getProperty(db, d.propertyId)?.name ?? "—"}</td>
                    <td className="px-3 py-2">{t.doc.types[d.type]}</td>
                    <td className="px-3 py-2">
                      <Badge color={daysUntil(d.expiryDate!) < 0 ? "red" : "amber"}>{d.expiryDate}</Badge>
                    </td>
                  </tr>
                ))}
            </Table>
          )}
        </Card>
      </div>

      <Card title={t.dash.complianceIssues}>
        {complianceBad.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.dash.allCompliant}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {complianceBad.map(({ property, bad }) => (
              <li key={property.id}>
                <Link href={`/properties/${property.id}`} className="text-green-800 hover:underline dark:text-green-400">
                  {property.name}
                </Link>
                <span className="ml-2 text-zinc-500">— {bad}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={t.dash.recentPayments}>
        {recent.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.rent.empty}</p>
        ) : (
          <Table head={[t.tenancy.property, t.common.paidDate, t.common.amount]}>
            {recent.map((p) => (
              <tr key={p.id} className="border-b border-zinc-100 dark:border-zinc-800">
                <td className="px-3 py-2">{propName(p.tenancyId)}</td>
                <td className="px-3 py-2">{p.paidDate}</td>
                <td className="px-3 py-2">{fmtGBP(p.paidAmount ?? p.amount)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
