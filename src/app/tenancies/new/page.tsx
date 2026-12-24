import Link from "next/link";
import { redirect } from "next/navigation";
import { createTenancy } from "@/lib/actions";
import { readDB, today } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { Checkbox, Field, PrimaryButton, SelectInput, TextArea, TextInput } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NewTenancyPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const t = await getT();
  const db = readDB();
  const sp = await searchParams;
  const preselect = sp.propertyId;

  if (db.properties.length === 0) redirect("/properties/new");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t.tenancy.add}</h1>
      <form action={createTenancy} className="flex max-w-xl flex-col gap-4">
        <Field label={t.tenancy.property}>
          <SelectInput name="propertyId" required defaultValue={preselect ?? ""}>
            <option value="" disabled>
              {t.tenancy.selectProperty}
            </option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {p.addressLine1}, {p.postcode}
              </option>
            ))}
          </SelectInput>
        </Field>

        <Field label={t.tenancy.tenants}>
          <div className="flex flex-col gap-1 rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
            {db.tenants.length === 0 && <span className="text-sm text-zinc-500">{t.tenant.empty}</span>}
            {db.tenants.map((ten) => (
              <label key={ten.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="tenantIds" value={ten.id} className="accent-green-700" />
                {ten.name}
              </label>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t.tenancy.startDate}>
            <TextInput name="startDate" type="date" required defaultValue={today()} />
          </Field>
          <Field label={t.tenancy.endDate}>
            <TextInput name="endDate" type="date" />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t.tenancy.rentAmount}>
            <TextInput name="rentAmount" type="number" step="0.01" min={0} required />
          </Field>
          <Field label={t.tenancy.rentFrequency}>
            <SelectInput name="rentFrequency" defaultValue="monthly">
              <option value="monthly">{t.tenancy.monthly}</option>
              <option value="weekly">{t.tenancy.weekly}</option>
            </SelectInput>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t.tenancy.depositAmount}>
            <TextInput name="depositAmount" type="number" step="0.01" min={0} />
          </Field>
          <Field label={t.tenancy.depositScheme}>
            <SelectInput name="depositScheme" defaultValue="DPS">
              <option value="DPS">DPS</option>
              <option value="MyDeposits">mydeposits</option>
              <option value="TDS">TDS</option>
              <option value="other">Other</option>
              <option value="none">None</option>
            </SelectInput>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Deposit Received Date (30-day statutory clock)">
            <TextInput name="depositReceivedDate" type="date" />
          </Field>
          <Field label={t.tenancy.depositProtectedDate}>
            <TextInput name="depositProtectedDate" type="date" />
          </Field>
        </div>

        <Checkbox name="howToRentGiven" label={t.tenancy.howToRentGiven} />
        <Checkbox name="rightToRentChecked" label={t.tenancy.rightToRentChecked} />

        <Field label={t.common.notes}>
          <TextArea name="notes" />
        </Field>

        <p className="text-xs text-zinc-500">{t.tenancy.scheduleNote}</p>
        <div className="flex gap-3">
          <PrimaryButton>{t.common.save}</PrimaryButton>
          <Link href="/tenancies" className="rounded-md border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
            {t.common.cancel}
          </Link>
        </div>
      </form>
    </div>
  );
}
