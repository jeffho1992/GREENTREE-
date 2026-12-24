import Link from "next/link";
import { Badge, Card, SelectInput, Table } from "@/components/ui";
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.doc.title}</h1>
        <Link href="/documents/new" className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          {t.doc.add}
        </Link>
      </div>

      <form method="GET" className="flex flex-wrap items-center gap-2">
        <SelectInput name="propertyId" defaultValue={propertyFilter} className="w-52 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900">
          <option value="">{t.common.all} ({t.property.title})</option>
          {db.properties.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </SelectInput>
        <SelectInput name="type" defaultValue={typeFilter} className="w-56 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900">
          <option value="">{t.common.all} ({t.doc.type})</option>
          {DOC_TYPES.map((dt) => (
            <option key={dt} value={dt}>{t.doc.types[dt]}</option>
          ))}
        </SelectInput>
        <button type="submit" className="rounded-md bg-green-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-800">
          {t.common.filter}
        </button>
        {(propertyFilter || typeFilter) && (
          <Link href="/documents" className="text-sm text-zinc-500 hover:underline">
            {t.common.reset}
          </Link>
        )}
      </form>

      <Card>
        {docs.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.doc.empty}</p>
        ) : (
          <Table head={[t.doc.property, t.doc.type, t.common.name, t.doc.issueDate, t.doc.expiryDate, t.common.actions]}>
            {docs.map((d) => {
              const days = d.expiryDate ? daysUntil(d.expiryDate) : null;
              return (
                <tr key={d.id} className="border-b border-zinc-100 dark:border-zinc-800">
                  <td className="px-3 py-2">{getProperty(db, d.propertyId)?.name ?? "—"}</td>
                  <td className="px-3 py-2">{t.doc.types[d.type]}</td>
                  <td className="px-3 py-2">
                    {d.fileName ? (
                      <a href={`/files/${d.fileName}`} target="_blank" className="text-green-800 hover:underline dark:text-green-400">
                        {d.name}
                      </a>
                    ) : (
                      d.name
                    )}
                  </td>
                  <td className="px-3 py-2">{d.issueDate ?? "—"}</td>
                  <td className="px-3 py-2">
                    {d.expiryDate ? (
                      <Badge color={days! < 0 ? "red" : days! <= 60 ? "amber" : "green"}>
                        {d.expiryDate}
                        {days! < 0 ? ` (${t.doc.expired})` : days! <= 60 ? ` (${t.doc.expiringSoon})` : ""}
                      </Badge>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <form action={deleteDocument}>
                      <input type="hidden" name="id" value={d.id} />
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
