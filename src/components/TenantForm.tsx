import Link from "next/link";
import type { Dict } from "@/lib/i18n";
import type { Tenant } from "@/lib/types";
import { Field, PrimaryButton, TextArea, TextInput } from "./ui";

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
