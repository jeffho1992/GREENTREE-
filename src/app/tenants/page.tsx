import Link from "next/link";
import { Badge, Card, Table } from "@/components/ui";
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.tenant.title}</h1>
        <Link href="/tenants/new" className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          {t.tenant.add}
        </Link>
      </div>
      <Card>
        {db.tenants.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.tenant.empty}</p>
        ) : (
          <Table head={[t.common.name, t.tenant.email, t.tenant.phone, t.tenant.currentTenancy, t.common.actions]}>
            {db.tenants.map((ten) => {
              const cur = currentTenancy(ten.id);
              const prop = cur ? getProperty(db, cur.propertyId) : undefined;
              return (
                <tr key={ten.id} className="border-b border-zinc-100 dark:border-zinc-800">
                  <td className="px-3 py-2 font-medium">{ten.name}</td>
                  <td className="px-3 py-2">{ten.email ?? "—"}</td>
                  <td className="px-3 py-2">{ten.phone ?? "—"}</td>
                  <td className="px-3 py-2">
                    {prop && cur ? (
                      <Link href={`/tenancies/${cur.id}`} className="text-green-800 hover:underline dark:text-green-400">
                        {prop.name}
                      </Link>
                    ) : (
                      <Badge color="zinc">—</Badge>
                    )}
                  </td>
                  <td className="flex gap-3 px-3 py-2">
                    <Link href={`/tenants/${ten.id}/edit`} className="text-sm text-green-800 hover:underline dark:text-green-400">
                      {t.common.edit}
                    </Link>
                    <form action={deleteTenant}>
                      <input type="hidden" name="id" value={ten.id} />
                      <ConfirmButton message={t.common.confirmDelete} className="text-sm text-red-600 hover:underline">
                        {t.common.delete}
                      </ConfirmButton>
                    </form>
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
