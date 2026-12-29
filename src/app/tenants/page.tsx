import Link from "next/link";
import { Badge, Card, StatCard, Table } from "@/components/ui";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteTenant } from "@/lib/actions";
import { getProperty, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function TenantsPage() {
  const t = await getT();
  const db = readDB();

  const currentTenancy = (tenantId: string) =>
    db.tenancies.find((x) => x.status === "active" && x.tenantIds.includes(tenantId));

  const activeTenants = db.tenants.filter((ten) => Boolean(currentTenancy(ten.id))).length;
  const passedRef = db.tenants.filter((ten) => ten.referencingStatus === "passed").length;
  const withGuarantor = db.tenants.filter((ten) => Boolean(ten.guarantorName)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.tenant.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Tenant directory, referencing status, guarantors, and active tenancy links
          </p>
        </div>
        <Link
          href="/tenants/new"
          className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
        >
          {t.tenant.add}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t.tenant.title} value={String(db.tenants.length)} />
        <StatCard label="In Active Tenancy" value={String(activeTenants)} tone="positive" />
        <StatCard label="Referencing Passed" value={String(passedRef)} tone="positive" />
        <StatCard label="With Guarantor" value={String(withGuarantor)} />
      </div>

      <Card title={`Directory (${db.tenants.length})`}>
        {db.tenants.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.tenant.empty}</p>
        ) : (
          <Table head={[t.common.name, t.tenant.email, t.tenant.phone, "Referencing", t.tenant.currentTenancy, t.common.actions]}>
            {db.tenants.map((ten) => {
              const cur = currentTenancy(ten.id);
              const prop = cur ? getProperty(db, cur.propertyId) : undefined;
              const refStatus = ten.referencingStatus ?? "not_started";
              const refColor =
                refStatus === "passed" ? "green" : refStatus === "failed" ? "red" : refStatus === "in_progress" ? "blue" : "zinc";
              return (
                <tr key={ten.id}>
                  <td className="px-3.5 py-2.5">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-100">{ten.name}</div>
                    {ten.guarantorName && (
                      <div className="text-xs text-zinc-500">Guarantor: {ten.guarantorName}</div>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{ten.email ?? "—"}</td>
                  <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{ten.phone ?? "—"}</td>
                  <td className="px-3.5 py-2.5">
                    <Badge color={refColor}>{refStatus.replace("_", " ")}</Badge>
                  </td>
                  <td className="px-3.5 py-2.5">
                    {prop && cur ? (
                      <Link href={`/tenancies/${cur.id}`} className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                        {prop.name}
                      </Link>
                    ) : (
                      <Badge color="zinc">—</Badge>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-3">
                      <Link href={`/tenants/${ten.id}/edit`} className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                        {t.common.edit}
                      </Link>
                      <form action={deleteTenant}>
                        <input type="hidden" name="id" value={ten.id} />
                        <ConfirmButton message={t.common.confirmDelete} className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">
                          {t.common.delete}
                        </ConfirmButton>
                      </form>
                    </div>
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
