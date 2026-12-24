import Link from "next/link";
import { Badge, Card, Table } from "@/components/ui";
import ConfirmButton from "@/components/ConfirmButton";
import { deleteDocument } from "@/lib/actions";
import { daysUntil, getProperty, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import type { DocType } from "@/lib/types";

export const dynamic = "force-dynamic";

const docTypes: DocType[] = [
  "tenancy_agreement", "gas_safety", "epc", "eicr", "deposit_certificate",
  "deposit_prescribed_info", "how_to_rent", "right_to_rent", "inventory",
  "alarm_test", "licence", "insurance", "section_notice", "legionella", "pat", "other",
];

export default async function DocumentsPage() {
  const t = await getT();
  const db = readDB();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.doc.title}</h1>
        <Link href="/documents/new" className="rounded-md bg-green-700 px-3 py-2 text-sm font-medium text-white hover:bg-green-800">
          {t.doc.add}
        </Link>
      </div>
      <Card>
        {db.documents.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.doc.empty}</p>
        ) : (
          <Table head={[t.doc.property, t.doc.type, t.common.name, t.doc.issueDate, t.doc.expiryDate, t.common.actions]}>
            {[...db.documents]
              .sort((a, b) => (a.expiryDate ?? "9999").localeCompare(b.expiryDate ?? "9999"))
              .map((d) => {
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
