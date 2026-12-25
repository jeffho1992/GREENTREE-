import Link from "next/link";
import { Badge, Card, StatCard, Table } from "@/components/ui";
import { activeTenancyForProperty, daysUntil, fmtGBP, getProperty, outstandingAmount, readDB, today } from "@/lib/db";
import { complianceFor, countBadItems } from "@/lib/compliance";
import { effectiveRentForDate, paymentStatus } from "@/lib/rent";
import { computeTaxYearSummary, currentUkTaxYearStart } from "@/lib/uk";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const t = await getT();
  const db = readDB();
  const now = today();

  const activeTenancies = db.tenancies.filter((x) => x.status === "active");
  const monthlyRent = activeTenancies
    .filter((x) => x.rentFrequency === "monthly")
    .reduce((s, x) => s + effectiveRentForDate(x, now), 0);
  const weeklyRentAsMonthly = activeTenancies
    .filter((x) => x.rentFrequency === "weekly")
    .reduce((s, x) => s + (effectiveRentForDate(x, now) * 52) / 12, 0);

  const allPayments = db.rentPayments.map((p) => ({ p, status: paymentStatus(p) }));
  const overdue = allPayments.filter((x) => x.status === "overdue" || x.status === "partial");
  const dueSoon = allPayments.filter((x) => {
    if (x.p.paidDate) return false;
    const d = daysUntil(x.p.dueDate);
    return d >= 0 && d <= 30;
  });

  const expiringDocs = db.documents.filter((d) => {
    if (!d.expiryDate) return false;
    return daysUntil(d.expiryDate) <= 60;
  });

  const complianceBad = db.properties
    .map((p) => ({
      property: p,
      items: complianceFor(db, p, activeTenancyForProperty(db, p.id), t),
    }))
    .map((x) => ({ ...x, bad: countBadItems(x.items) }))
    .filter((x) => x.bad > 0);

  const openMaintenance = db.maintenanceTickets
    .filter((m) => m.status !== "resolved")
    .sort((a, b) => b.reportedDate.localeCompare(a.reportedDate));

  const taxSummary = computeTaxYearSummary(db, currentUkTaxYearStart(now));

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
  const occupancyPct = db.properties.length > 0 ? Math.round((activeTenancies.length / db.properties.length) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.dash.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            UK Tax Year {taxSummary.label} · {db.properties.length} properties · {occupancyPct}% occupancy
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/properties/new"
            className="inline-flex items-center rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-800"
          >
            {t.dash.addProperty}
          </Link>
          <Link
            href="/tenants/new"
            className="inline-flex items-center rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {t.dash.addTenant}
          </Link>
          <Link
            href="/tenancies/new"
            className="inline-flex items-center rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-2xs transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {t.dash.addTenancy}
          </Link>
          <Link
            href="/reports"
            className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100/80 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
          >
            {t.nav.reports}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label={t.dash.totalProperties} value={String(db.properties.length)} sublabel={`${occupancyPct}% occupied`} />
        <StatCard label={t.dash.activeTenancies} value={String(activeTenancies.length)} tone="positive" />
        <StatCard label={t.dash.monthlyRent} value={fmtGBP(monthlyRent + weeklyRentAsMonthly)} tone="positive" />
        <StatCard
          label={t.dash.overdueRent}
          value={overdue.length > 0 ? fmtGBP(overdueAmount) : "£0.00"}
          sublabel={overdue.length > 0 ? `${overdue.length} unpaid` : t.dash.noOverdue}
          tone={overdue.length > 0 ? "danger" : "neutral"}
        />
        <Link href="/maintenance" className="block">
          <StatCard
            label={t.nav.maintenance}
            value={String(openMaintenance.length)}
            sublabel={openMaintenance.length > 0 ? "Open tickets" : "All resolved"}
            tone={openMaintenance.length > 0 ? "warning" : "neutral"}
          />
        </Link>
        <Link href="/finance" className="block">
          <StatCard
            label={`UK Tax Net (${taxSummary.label})`}
            value={fmtGBP(taxSummary.netTaxableProfit)}
            sublabel={`Income ${fmtGBP(taxSummary.totalRentCollected)}`}
            tone={taxSummary.netTaxableProfit >= 0 ? "positive" : "danger"}
          />
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title={`${t.dash.dueSoon} / ${t.dash.overdueRent}`}
          actions={
            <Link href="/rent" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
              View all →
            </Link>
          }
        >
          {dueSoon.length === 0 && overdue.length === 0 ? (
            <p className="text-sm text-zinc-500">{t.dash.noOverdue}</p>
          ) : (
            <Table head={[t.tenancy.property, t.common.dueDate, t.common.amount, t.common.status]}>
              {[...overdue, ...dueSoon]
                .sort((a, b) => a.p.dueDate.localeCompare(b.p.dueDate))
                .slice(0, 8)
                .map(({ p, status }) => (
                  <tr key={p.id}>
                    <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">{propName(p.tenancyId)}</td>
                    <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{p.dueDate}</td>
                    <td className="tabular-nums px-3.5 py-2.5 font-medium">{fmtGBP(outstandingAmount(p))}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge color={status === "overdue" ? "red" : status === "partial" ? "amber" : "blue"}>
                        {t.rent[status as "overdue" | "partial" | "due" | "upcoming"]}
                      </Badge>
                    </td>
                  </tr>
                ))}
            </Table>
          )}
        </Card>

        <Card
          title={t.dash.expiringDocs}
          actions={
            <Link href="/documents" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
              View all →
            </Link>
          }
        >
          {expiringDocs.length === 0 ? (
            <p className="text-sm text-zinc-500">{t.dash.noExpiring}</p>
          ) : (
            <Table head={[t.doc.property, t.doc.type, t.doc.expiryDate]}>
              {expiringDocs
                .sort((a, b) => (a.expiryDate ?? "").localeCompare(b.expiryDate ?? ""))
                .slice(0, 8)
                .map((d) => (
                  <tr key={d.id}>
                    <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                      {getProperty(db, d.propertyId)?.name ?? "—"}
                    </td>
                    <td className="px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{t.doc.types[d.type]}</td>
                    <td className="px-3.5 py-2.5">
                      <Badge color={daysUntil(d.expiryDate!) < 0 ? "red" : "amber"}>{d.expiryDate}</Badge>
                    </td>
                  </tr>
                ))}
            </Table>
          )}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card
          title={t.dash.complianceIssues}
          actions={
            <Link href="/properties" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
              Portfolio →
            </Link>
          }
        >
          {complianceBad.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
              <Badge color="green">OK</Badge>
              <span>{t.dash.allCompliant}</span>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
              {complianceBad.map(({ property, bad }) => (
                <li key={property.id} className="flex items-center justify-between py-2.5">
                  <Link href={`/properties/${property.id}`} className="font-medium text-zinc-900 hover:text-emerald-700 dark:text-zinc-100 dark:hover:text-emerald-400">
                    {property.name}
                  </Link>
                  <Badge color="red">{bad} issue(s)</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title={t.nav.maintenance}
          actions={
            <Link href="/maintenance" className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
              Manage →
            </Link>
          }
        >
          {openMaintenance.length === 0 ? (
            <p className="text-sm text-zinc-500">No open maintenance tickets.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
              {openMaintenance.slice(0, 6).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">{m.title}</div>
                    <div className="text-xs text-zinc-500">
                      {getProperty(db, m.propertyId)?.name ?? "—"} · {m.reportedDate}
                    </div>
                  </div>
                  <Badge color={m.priority === "emergency" || m.priority === "high" ? "red" : "amber"}>{m.priority}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title={t.dash.recentPayments}>
        {recent.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.rent.empty}</p>
        ) : (
          <Table head={[t.tenancy.property, t.common.paidDate, t.common.amount]}>
            {recent.map((p) => (
              <tr key={p.id}>
                <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">{propName(p.tenancyId)}</td>
                <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{p.paidDate}</td>
                <td className="tabular-nums px-3.5 py-2.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  {fmtGBP(p.paidAmount ?? p.amount)}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
