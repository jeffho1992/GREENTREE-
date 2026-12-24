import Link from "next/link";
import { Badge, Card, Table } from "@/components/ui";
import { fmtGBP, getProperty, getTenant, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function TenanciesPage() {
  const t = await getT();
  const db = readDB();
  const statusKey = (s: string) => `status${s[0].toUpperCase()}${s.slice(1)}` as "statusActive";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.tenancy.title}</h1>
        <Link href="/tenancies/new" className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          {t.tenancy.add}
        </Link>
      </div>
      <Card>
        {db.tenancies.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.tenancy.empty}</p>
        ) : (
          <Table head={[t.tenancy.property, t.tenancy.tenants, t.tenancy.startDate, t.tenancy.endDate, t.tenancy.rentAmount, t.common.status]}>
            {[...db.tenancies]
              .sort((a, b) => b.startDate.localeCompare(a.startDate))
              .map((ten) => (
                <tr key={ten.id} className="border-b border-zinc-100 dark:border-zinc-800">
                  <td className="px-3 py-2">
                    <Link href={`/tenancies/${ten.id}`} className="font-medium text-green-800 hover:underline dark:text-green-400">
                      {getProperty(db, ten.propertyId)?.name ?? "?"}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{ten.tenantIds.map((tid) => getTenant(db, tid)?.name ?? "?").join(", ") || "—"}</td>
                  <td className="px-3 py-2">{ten.startDate}</td>
                  <td className="px-3 py-2">{ten.endDate ?? "—"}</td>
                  <td className="px-3 py-2">
                    {fmtGBP(ten.rentAmount)} / {ten.rentFrequency === "monthly" ? t.tenancy.monthly : t.tenancy.weekly}
                  </td>
                  <td className="px-3 py-2">
                    <Badge color={ten.status === "active" ? "green" : ten.status === "upcoming" ? "blue" : "zinc"}>
                      {t.tenancy[statusKey(ten.status)]}
                    </Badge>
                  </td>
                </tr>
              ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
