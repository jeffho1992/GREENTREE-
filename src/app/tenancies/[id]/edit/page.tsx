import Link from "next/link";
import { notFound } from "next/navigation";
import { updateTenancy } from "@/lib/actions";
import { getProperty, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { Checkbox, Field, PrimaryButton, SelectInput, TextArea, TextInput } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function EditTenancyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const db = readDB();
  const ten = db.tenancies.find((x) => x.id === id);
  if (!ten) notFound();
  const prop = getProperty(db, ten.propertyId);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">
        {t.tenancy.edit} — {prop?.name ?? ""}
      </h1>
      <form action={updateTenancy} className="flex max-w-xl flex-col gap-4">
        <input type="hidden" name="id" value={ten.id} />

        <Field label={t.tenancy.tenants}>
          <div className="flex flex-col gap-1 rounded-md border border-zinc-300 p-3 dark:border-zinc-700">
            {db.tenants.length === 0 && <span className="text-sm text-zinc-500">{t.tenant.empty}</span>}
            {db.tenants.map((tenant) => (
              <label key={tenant.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="tenantIds"
                  value={tenant.id}
                  defaultChecked={ten.tenantIds.includes(tenant.id)}
                  className="accent-green-700"
                />
                {tenant.name}
              </label>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t.tenancy.startDate}>
            <TextInput name="startDate" type="date" required defaultValue={ten.startDate} />
          </Field>
          <Field label={t.tenancy.endDate}>
            <TextInput name="endDate" type="date" defaultValue={ten.endDate ?? ""} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t.tenancy.rentAmount}>
            <TextInput name="rentAmount" type="number" step="0.01" min={0} required defaultValue={ten.rentAmount} />
          </Field>
          <Field label={t.tenancy.rentFrequency}>
            <SelectInput name="rentFrequency" defaultValue={ten.rentFrequency}>
              <option value="monthly">{t.tenancy.monthly}</option>
              <option value="weekly">{t.tenancy.weekly}</option>
            </SelectInput>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label={t.tenancy.depositAmount}>
            <TextInput name="depositAmount" type="number" step="0.01" min={0} defaultValue={ten.depositAmount ?? ""} />
          </Field>
          <Field label={t.tenancy.depositScheme}>
            <SelectInput name="depositScheme" defaultValue={ten.depositScheme}>
              <option value="DPS">DPS</option>
              <option value="MyDeposits">mydeposits</option>
              <option value="TDS">TDS</option>
              <option value="other">Other</option>
              <option value="none">None</option>
            </SelectInput>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Holding Deposit (£, 1-week cap)">
            <TextInput name="holdingDepositAmount" type="number" step="0.01" min={0} defaultValue={ten.holdingDepositAmount ?? ""} />
          </Field>
          <Field label="Holding Deposit Paid Date">
            <TextInput name="holdingDepositPaidDate" type="date" defaultValue={ten.holdingDepositPaidDate ?? ""} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Deposit Received Date (30-day statutory clock)">
            <TextInput name="depositReceivedDate" type="date" defaultValue={ten.depositReceivedDate ?? ""} />
          </Field>
          <Field label={t.tenancy.depositProtectedDate}>
            <TextInput name="depositProtectedDate" type="date" defaultValue={ten.depositProtectedDate ?? ""} />
          </Field>
        </div>

        <Checkbox name="howToRentGiven" label={t.tenancy.howToRentGiven} defaultChecked={ten.howToRentGiven} />
        <Checkbox name="rightToRentChecked" label={t.tenancy.rightToRentChecked} defaultChecked={ten.rightToRentChecked} />

        <div className="grid grid-cols-3 gap-4">
          <Field label="Break Clause (months)">
            <TextInput name="breakClauseMonths" type="number" min={0} defaultValue={ten.breakClauseMonths ?? ""} />
          </Field>
          <Field label="Landlord Signed">
            <TextInput name="landlordSignedDate" type="date" defaultValue={ten.landlordSignedDate ?? ""} />
          </Field>
          <Field label="Tenant Signed">
            <TextInput name="tenantSignedDate" type="date" defaultValue={ten.tenantSignedDate ?? ""} />
          </Field>
        </div>

        <div className="flex flex-wrap gap-4">
          <Checkbox name="petsAllowed" label="Pets permitted" defaultChecked={ten.petsAllowed} />
          <Checkbox name="billsIncluded" label="Utilities / bills included" defaultChecked={ten.billsIncluded} />
        </div>

        <Field label="AST Custom Clauses (printed in Tenancy Agreement PDF)">
          <TextArea name="customClauses" defaultValue={ten.customClauses ?? ""} />
        </Field>

        <Field label={t.common.notes}>
          <TextArea name="notes" defaultValue={ten.notes ?? ""} />
        </Field>

        <div className="flex gap-3">
          <PrimaryButton>{t.common.save}</PrimaryButton>
          <Link href={`/tenancies/${ten.id}`} className="rounded-md border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
            {t.common.cancel}
          </Link>
        </div>
      </form>
    </div>
  );
}
