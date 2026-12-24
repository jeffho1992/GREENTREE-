import Link from "next/link";
import { Badge, Card, Table } from "@/components/ui";
import { activeTenancyForProperty, fmtGBP, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function PropertiesPage() {
  const t = await getT();
  const db = readDB();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.property.title}</h1>
        <Link href="/properties/new" className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          {t.property.add}
        </Link>
      </div>
      <Card>
        {db.properties.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.property.empty}</p>
        ) : (
          <Table head={[t.property.name, t.property.address, t.property.type, t.tenancy.title, t.tenancy.rentAmount, t.common.status]}>
            {db.properties.map((p) => {
              const ten = activeTenancyForProperty(db, p.id);
              return (
                <tr key={p.id} className="border-b border-zinc-100 dark:border-zinc-800">
                  <td className="px-3 py-2">
                    <Link href={`/properties/${p.id}`} className="font-medium text-green-800 hover:underline dark:text-green-400">
                      {p.name}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-zinc-600 dark:text-zinc-400">
                    {p.addressLine1}, {p.city} {p.postcode}
                  </td>
                  <td className="px-3 py-2">{t.property[`type${p.propertyType[0].toUpperCase()}${p.propertyType.slice(1)}` as "typeHouse"]}</td>
                  <td className="px-3 py-2">
                    {ten ? (
                      <Link href={`/tenancies/${ten.id}`} className="text-green-800 hover:underline dark:text-green-400">
                        {t.tenancy[`status${ten.status[0].toUpperCase()}${ten.status.slice(1)}` as "statusActive"]}
                      </Link>
                    ) : (
                      t.common.none
                    )}
                  </td>
                  <td className="px-3 py-2">{ten ? fmtGBP(ten.rentAmount) : t.common.none}</td>
                  <td className="px-3 py-2">
                    <Badge color={ten ? "green" : "zinc"}>{ten ? t.tenancy.statusActive : "—"}</Badge>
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
