import Link from "next/link";
import { Badge, Card, StatCard, Table, inputCls } from "@/components/ui";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteDocument } from "@/lib/actions";
import { daysUntil, getProperty, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import type { DocType } from "@/lib/types";

export const dynamic = "force-dynamic";

const DOC_TYPES: DocType[] = [
  "tenancy_agreement", "gas_safety", "epc", "eicr", "deposit_certificate",
  "deposit_prescribed_info", "how_to_rent", "right_to_rent", "inventory",
  "alarm_test", "licence", "insurance", "section_notice", "legionella", "pat", "other",
];

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const t = await getT();
  const db = readDB();
  const sp = await searchParams;
  const propertyFilter = sp.propertyId || "";
  const typeFilter = sp.type || "";

  const docs = [...db.documents]
    .filter((d) => (!propertyFilter || d.propertyId === propertyFilter) && (!typeFilter || d.type === typeFilter))
    .sort((a, b) => (a.expiryDate ?? "9999").localeCompare(b.expiryDate ?? "9999"));

  const expiredCount = db.documents.filter((d) => d.expiryDate && daysUntil(d.expiryDate) < 0).length;
  const expiringCount = db.documents.filter((d) => {
    if (!d.expiryDate) return false;
    const delta = daysUntil(d.expiryDate);
    return delta >= 0 && delta <= 60;
  }).length;
  const withFiles = db.documents.filter((d) => Boolean(d.fileName)).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.doc.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Compliance certificates, AST agreements, deposit paperwork, and expiry tracking
          </p>
        </div>
        <Link
          href="/documents/new"
          className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
        >
          {t.doc.add}
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Documents" value={String(db.documents.length)} />
        <StatCard label="Attached Files" value={String(withFiles)} tone="positive" />
        <StatCard label="Expiring (60d)" value={String(expiringCount)} tone={expiringCount > 0 ? "warning" : "neutral"} />
        <StatCard label="Expired" value={String(expiredCount)} tone={expiredCount > 0 ? "danger" : "positive"} />
      </div>

      <form method="GET" className="flex flex-wrap items-center gap-2">
        <select name="propertyId" defaultValue={propertyFilter} className={`${inputCls} w-auto py-1.5 text-xs`}>
          <option value="">{t.common.all} ({t.property.title})</option>
          {db.properties.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select name="type" defaultValue={typeFilter} className={`${inputCls} w-auto py-1.5 text-xs`}>
          <option value="">{t.common.all} ({t.doc.type})</option>
          {DOC_TYPES.map((dt) => (
            <option key={dt} value={dt}>{t.doc.types[dt]}</option>
          ))}
        </select>
        <button type="submit" className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800">
          {t.common.filter}
        </button>
        {(propertyFilter || typeFilter) && (
          <Link href="/documents" className="text-xs font-medium text-zinc-500 hover:underline">
            {t.common.reset}
          </Link>
        )}
      </form>

      <Card title={`Vault (${docs.length})`}>
        {docs.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.doc.empty}</p>
        ) : (
          <Table head={[t.doc.property, t.doc.type, t.common.name, t.doc.issueDate, t.doc.expiryDate, t.common.actions]}>
            {docs.map((d) => {
              const days = d.expiryDate ? daysUntil(d.expiryDate) : null;
              return (
                <tr key={d.id}>
                  <td className="px-3.5 py-2.5 font-medium">{getProperty(db, d.propertyId)?.name ?? "—"}</td>
                  <td className="px-3.5 py-2.5">
                    <Badge color="zinc">{t.doc.types[d.type]}</Badge>
                  </td>
                  <td className="px-3.5 py-2.5">
                    {d.fileName ? (
                      <a href={`/files/${d.fileName}`} target="_blank" rel="noopener noreferrer" className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
                        {d.name}
                      </a>
                    ) : (
                      d.name
                    )}
                  </td>
                  <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{d.issueDate ?? "—"}</td>
                  <td className="tabular-nums px-3.5 py-2.5">
                    {d.expiryDate ? (
                      <Badge color={days! < 0 ? "red" : days! <= 60 ? "amber" : "green"}>
                        {d.expiryDate}
                        {days! < 0 ? ` (${t.doc.expired})` : days! <= 60 ? ` (${t.doc.expiringSoon})` : ""}
                      </Badge>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <form action={deleteDocument}>
                      <input type="hidden" name="id" value={d.id} />
                      <ConfirmButton message={t.common.confirmDelete} className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">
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
