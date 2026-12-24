import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, Table } from "@/components/ui";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteProperty, deleteDocument } from "@/lib/actions";
import {
  activeTenancyForProperty,
  documentsForProperty,
  fmtGBP,
  getTenant,
  readDB,
  tenanciesForProperty,
} from "@/lib/db";
import { complianceFor } from "@/lib/compliance";
import { getT } from "@/lib/i18n";

export const dynamic = "force-dynamic";

const statusColor = { ok: "green", expiring: "amber", expired: "red", missing: "red", na: "zinc" } as const;
const statusLabel = (t: Awaited<ReturnType<typeof getT>>, s: string) =>
  ({ ok: t.compliance.ok, expiring: t.compliance.expiring, expired: t.compliance.expired, missing: t.compliance.missing, na: t.compliance.notRequired })[s] ?? s;

export default async function PropertyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const db = readDB();
  const p = db.properties.find((x) => x.id === id);
  if (!p) notFound();

  const tenancies = tenanciesForProperty(db, id);
  const active = activeTenancyForProperty(db, id);
  const docs = documentsForProperty(db, id);
  const compliance = complianceFor(db, p, active, t);
  const statusKey = (s: string) => `status${s[0].toUpperCase()}${s.slice(1)}` as "statusActive";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{p.name}</h1>
          <p className="text-sm text-zinc-500">
            {p.addressLine1}
            {p.addressLine2 ? `, ${p.addressLine2}` : ""}, {p.city} {p.postcode} · {p.bedrooms} bed ·{" "}
            {t.property[`type${p.propertyType[0].toUpperCase()}${p.propertyType.slice(1)}` as "typeHouse"]}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/properties/${p.id}/edit`} className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700">
            {t.common.edit}
          </Link>
          <form action={deleteProperty}>
            <input type="hidden" name="id" value={p.id} />
            <ConfirmButton message={`${t.common.confirmDelete} ${t.property.deleteWarn}`}>{t.common.delete}</ConfirmButton>
          </form>
        </div>
      </div>

      <Card title={t.property.compliance}>
        {!active && <p className="mb-2 text-xs text-zinc-500">{t.compliance.noTenancy}</p>}
        <ul className="flex flex-col gap-2">
          {compliance.map((item) => (
            <li key={item.key} className="flex items-center justify-between gap-4 text-sm">
              <span>{item.label}</span>
              <span className="flex items-center gap-2">
                {item.detail && <span className="text-xs text-zinc-500">{item.detail}</span>}
                <Badge color={statusColor[item.status]}>{statusLabel(t, item.status)}</Badge>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title={t.property.tenancies}
        actions={
          <Link href={`/tenancies/new?propertyId=${p.id}`} className="text-sm text-green-800 hover:underline dark:text-green-400">
            + {t.tenancy.add}
          </Link>
        }
      >
        {tenancies.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.tenancy.empty}</p>
        ) : (
          <Table head={[t.tenancy.tenants, t.tenancy.startDate, t.tenancy.endDate, t.tenancy.rentAmount, t.common.status]}>
            {tenancies.map((ten) => (
              <tr key={ten.id} className="border-b border-zinc-100 dark:border-zinc-800">
                <td className="px-3 py-2">
                  <Link href={`/tenancies/${ten.id}`} className="text-green-800 hover:underline dark:text-green-400">
                    {ten.tenantIds.map((tid) => getTenant(db, tid)?.name ?? "?").join(", ") || "—"}
                  </Link>
                </td>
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

      <Card
        title={t.property.documents}
        actions={
          <Link href={`/documents/new?propertyId=${p.id}`} className="text-sm text-green-800 hover:underline dark:text-green-400">
            + {t.doc.add}
          </Link>
        }
      >
        {docs.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.doc.empty}</p>
        ) : (
          <Table head={[t.doc.type, t.common.name, t.doc.expiryDate, t.common.actions]}>
            {docs.map((d) => (
              <tr key={d.id} className="border-b border-zinc-100 dark:border-zinc-800">
                <td className="px-3 py-2">{t.doc.types[d.type]}</td>
                <td className="px-3 py-2">
                  {d.fileName ? (
                    <a href={`/files/${d.fileName}`} className="text-green-800 hover:underline dark:text-green-400" target="_blank">
                      {d.name}
                    </a>
                  ) : (
                    d.name
                  )}
                </td>
                <td className="px-3 py-2">{d.expiryDate ?? "—"}</td>
                <td className="px-3 py-2">
                  <form action={deleteDocument}>
                    <input type="hidden" name="id" value={d.id} />
                    <ConfirmButton message={t.common.confirmDelete} className="text-sm text-red-600 hover:underline">
                      {t.common.delete}
                    </ConfirmButton>
                  </form>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
