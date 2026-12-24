import Link from "next/link";
import type { Dict } from "@/lib/i18n";
import type { Tenant } from "@/lib/types";
import { Checkbox, Field, PrimaryButton, SelectInput, TextArea, TextInput } from "./ui";

export default function TenantForm({
  t,
  action,
  tenant,
}: {
  t: Dict;
  action: (fd: FormData) => Promise<void>;
  tenant?: Tenant;
}) {
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      {tenant && <input type="hidden" name="id" value={tenant.id} />}
      <Field label={t.common.name}>
        <TextInput name="name" required defaultValue={tenant?.name} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label={t.tenant.email}>
          <TextInput name="email" type="email" defaultValue={tenant?.email} />
        </Field>
        <Field label={t.tenant.phone}>
          <TextInput name="phone" defaultValue={tenant?.phone} />
        </Field>
      </div>
      <div className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
        <div className="mb-2 text-sm font-medium">{t.openrent.referencing}</div>
        <div className="flex flex-col gap-3">
          <Field label={t.common.status}>
            <SelectInput name="referencingStatus" defaultValue={tenant?.referencingStatus ?? "not_started"}>
              <option value="not_started">Not started</option>
              <option value="in_progress">In progress</option>
              <option value="passed">Passed</option>
              <option value="failed">Failed</option>
            </SelectInput>
          </Field>
          <div className="flex flex-wrap gap-4">
            <Checkbox name="creditCheckPassed" label="Credit check passed" defaultChecked={tenant?.creditCheckPassed} />
            <Checkbox name="affordabilityPassed" label="Affordability passed" defaultChecked={tenant?.affordabilityPassed} />
            <Checkbox name="previousLandlordRef" label="Previous landlord ref" defaultChecked={tenant?.previousLandlordRef} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Guarantor name (optional)">
              <TextInput name="guarantorName" defaultValue={tenant?.guarantorName} />
            </Field>
            <Field label="Guarantor contact">
              <TextInput name="guarantorContact" defaultValue={tenant?.guarantorContact} />
            </Field>
          </div>
        </div>
      </div>
      <Field label={t.common.notes}>
        <TextArea name="notes" defaultValue={tenant?.notes} />
      </Field>
      <div className="flex gap-3">
        <PrimaryButton>{t.common.save}</PrimaryButton>
        <Link href="/tenants" className="rounded-md border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
          {t.common.cancel}
        </Link>
      </div>
    </form>
  );
}
