import Link from "next/link";
import { redirect } from "next/navigation";
import { createDocument } from "@/lib/actions";
import { readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { Field, PrimaryButton, SelectInput, TextArea, TextInput } from "@/components/ui";
import type { DocType } from "@/lib/types";

export const dynamic = "force-dynamic";

const docTypes: DocType[] = [
  "tenancy_agreement", "gas_safety", "epc", "eicr", "deposit_certificate",
  "deposit_prescribed_info", "how_to_rent", "right_to_rent", "inventory",
  "alarm_test", "licence", "insurance", "section_notice", "legionella", "pat", "other",
];

export default async function NewDocumentPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const t = await getT();
  const db = readDB();
  const sp = await searchParams;

  if (db.properties.length === 0) redirect("/properties/new");

  const preProperty = sp.propertyId ?? "";
  const preTenancy = sp.tenancyId ?? "";
  const tenancyOptions = db.tenancies.filter((x) => x.status !== "ended");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t.doc.add}</h1>
      <form action={createDocument} className="flex max-w-xl flex-col gap-4">
        <Field label={t.doc.property}>
          <SelectInput name="propertyId" required defaultValue={preProperty}>
            <option value="" disabled>
              {t.tenancy.selectProperty}
            </option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t.doc.tenancy}>
          <SelectInput name="tenancyId" defaultValue={preTenancy}>
            <option value="">—</option>
            {tenancyOptions.map((x) => (
              <option key={x.id} value={x.id}>
                {db.properties.find((p) => p.id === x.propertyId)?.name} — {x.startDate}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t.doc.type}>
          <SelectInput name="type" defaultValue="other">
            {docTypes.map((dt) => (
              <option key={dt} value={dt}>
                {t.doc.types[dt]}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label={t.common.name}>
          <TextInput name="name" required />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label={t.doc.issueDate}>
            <TextInput name="issueDate" type="date" />
          </Field>
          <Field label={t.doc.expiryDate}>
            <TextInput name="expiryDate" type="date" />
          </Field>
        </div>
        <Field label={t.doc.file}>
          <TextInput name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx" />
        </Field>
        <Field label={t.common.notes}>
          <TextArea name="notes" />
        </Field>
        <div className="flex gap-3">
          <PrimaryButton>{t.common.save}</PrimaryButton>
          <Link href="/documents" className="rounded-md border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
            {t.common.cancel}
          </Link>
        </div>
      </form>
    </div>
  );
}
