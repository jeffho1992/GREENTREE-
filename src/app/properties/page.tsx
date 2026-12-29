import Link from "next/link";
import { Badge, Card, StatCard, Table } from "@/components/ui";
import { complianceFor, countBadItems } from "@/lib/compliance";
import { activeTenancyForProperty, fmtGBP, readDB, today } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { effectiveRentForDate } from "@/lib/rent";

export const dynamic = "force-dynamic";

export default async function PropertiesPage() {
  const t = await getT();
  const db = readDB();
  const now = today();

  const rows = db.properties.map((p) => {
    const ten = activeTenancyForProperty(db, p.id);
    const bad = countBadItems(complianceFor(db, p, ten, t));
    const rent = ten ? effectiveRentForDate(ten, now) : null;
    return { p, ten, bad, rent };
  });

  const occupiedCount = rows.filter((r) => Boolean(r.ten)).length;
  const vacantCount = rows.length - occupiedCount;
  const issuesCount = rows.filter((r) => r.bad > 0).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.property.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Manage UK rental properties, occupancy, active rent, and statutory compliance status
          </p>
        </div>
        <Link
          href="/properties/new"
          className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
        >
          {t.property.add}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t.property.title} value={String(rows.length)} />
        <StatCard label={t.tenancy.statusActive} value={String(occupiedCount)} tone="positive" />
        <StatCard label="Vacant" value={String(vacantCount)} tone={vacantCount > 0 ? "warning" : "neutral"} />
        <StatCard label="Compliance Alerts" value={String(issuesCount)} tone={issuesCount > 0 ? "danger" : "positive"} />
      </div>

      <Card title={`Portfolio (${rows.length})`}>
        {rows.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.property.empty}</p>
        ) : (
          <Table head={[t.property.name, t.property.address, t.property.type, t.tenancy.title, t.tenancy.rentAmount, "Compliance", t.common.status]}>
            {rows.map(({ p, ten, bad, rent }) => (
              <tr key={p.id}>
                <td className="px-3.5 py-2.5">
                  <Link href={`/properties/${p.id}`} className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
                    {p.name}
                  </Link>
                </td>
                <td className="px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">
                  {p.addressLine1}, {p.city} {p.postcode}
                </td>
                <td className="px-3.5 py-2.5">
                  <Badge color="zinc">{t.property[`type${p.propertyType[0].toUpperCase()}${p.propertyType.slice(1)}` as "typeHouse"]}</Badge>
                </td>
                <td className="px-3.5 py-2.5">
                  {ten ? (
                    <Link href={`/tenancies/${ten.id}`} className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                      {t.tenancy[`status${ten.status[0].toUpperCase()}${ten.status.slice(1)}` as "statusActive"]}
                    </Link>
                  ) : (
                    <span className="text-zinc-400">{t.common.none}</span>
                  )}
                </td>
                <td className="tabular-nums px-3.5 py-2.5 font-medium">
                  {rent !== null ? fmtGBP(rent) : <span className="text-zinc-400">{t.common.none}</span>}
                </td>
                <td className="px-3.5 py-2.5">
                  <Badge color={bad === 0 ? "green" : "red"}>{bad === 0 ? "OK" : `${bad} issue(s)`}</Badge>
                </td>
                <td className="px-3.5 py-2.5">
                  <Badge color={ten ? "green" : "zinc"}>{ten ? t.tenancy.statusActive : "Vacant"}</Badge>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
