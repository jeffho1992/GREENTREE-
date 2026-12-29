import Link from "next/link";
import { Badge, Card, StatCard, Table } from "@/components/ui";
import { fmtGBP, getProperty, getTenant, readDB, today } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { effectiveRentForDate } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function TenanciesPage() {
  const t = await getT();
  const db = readDB();
  const now = today();
  const statusKey = (s: string) => `status${s[0].toUpperCase()}${s.slice(1)}` as "statusActive";

  const active = db.tenancies.filter((x) => x.status === "active");
  const upcoming = db.tenancies.filter((x) => x.status === "upcoming");
  const ended = db.tenancies.filter((x) => x.status === "ended");
  const monthlyRoll = active.reduce((sum, x) => {
    const r = effectiveRentForDate(x, now);
    return sum + (x.rentFrequency === "weekly" ? (r * 52) / 12 : r);
  }, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.tenancy.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            AST agreements, deposit protection, renewals, rent reviews, and Section 13 compliance
          </p>
        </div>
        <Link
          href="/tenancies/new"
          className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
        >
          {t.tenancy.add}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t.tenancy.statusActive} value={String(active.length)} tone="positive" />
        <StatCard label={t.tenancy.statusUpcoming} value={String(upcoming.length)} />
        <StatCard label={t.tenancy.statusEnded} value={String(ended.length)} />
        <StatCard label="Monthly Rent Roll" value={fmtGBP(monthlyRoll)} tone="positive" />
      </div>

      <Card title={`Agreements (${db.tenancies.length})`}>
        {db.tenancies.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.tenancy.empty}</p>
        ) : (
          <Table head={[t.tenancy.property, t.tenancy.tenants, t.tenancy.startDate, t.tenancy.endDate, t.tenancy.rentAmount, t.common.status]}>
            {[...db.tenancies]
              .sort((a, b) => b.startDate.localeCompare(a.startDate))
              .map((ten) => {
                const effRent = effectiveRentForDate(ten, now);
                return (
                  <tr key={ten.id}>
                    <td className="px-3.5 py-2.5">
                      <Link href={`/tenancies/${ten.id}`} className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
                        {getProperty(db, ten.propertyId)?.name ?? "?"}
                      </Link>
                    </td>
                    <td className="px-3.5 py-2.5">{ten.tenantIds.map((tid) => getTenant(db, tid)?.name ?? "?").join(", ") || "—"}</td>
                    <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{ten.startDate}</td>
                    <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{ten.endDate ?? "Periodic"}</td>
                    <td className="tabular-nums px-3.5 py-2.5 font-medium">
                      {fmtGBP(effRent)} / {ten.rentFrequency === "monthly" ? t.tenancy.monthly : t.tenancy.weekly}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <Badge color={ten.status === "active" ? "green" : ten.status === "upcoming" ? "blue" : "zinc"}>
                        {t.tenancy[statusKey(ten.status)]}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
          </Table>
        )}
      </Card>
    </div>
  );
}
