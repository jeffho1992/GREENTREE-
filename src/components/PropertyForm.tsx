import Link from "next/link";
import type { Dict } from "@/lib/i18n";
import type { Property } from "@/lib/types";
import { Checkbox, Field, PrimaryButton, SelectInput, TextArea, TextInput } from "./ui";

export default function PropertyForm({
  t,
  action,
  property,
  cancelHref,
}: {
  t: Dict;
  action: (fd: FormData) => Promise<void>;
  property?: Property;
  cancelHref: string;
}) {
  const p = property;
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label={t.property.name}>
        <TextInput name="name" required defaultValue={p?.name} />
      </Field>
      <Field label={t.property.addressLine1}>
        <TextInput name="addressLine1" required defaultValue={p?.addressLine1} />
      </Field>
      <Field label={t.property.addressLine2}>
        <TextInput name="addressLine2" defaultValue={p?.addressLine2} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label={t.property.city}>
          <TextInput name="city" required defaultValue={p?.city} />
        </Field>
        <Field label={t.property.postcode}>
          <TextInput name="postcode" required defaultValue={p?.postcode} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label={t.property.type}>
          <SelectInput name="propertyType" defaultValue={p?.propertyType ?? "house"}>
            <option value="house">{t.property.typeHouse}</option>
            <option value="flat">{t.property.typeFlat}</option>
            <option value="hmo">{t.property.typeHmo}</option>
            <option value="other">{t.property.typeOther}</option>
          </SelectInput>
        </Field>
        <Field label={t.property.bedrooms}>
          <TextInput name="bedrooms" type="number" min={0} defaultValue={p?.bedrooms ?? 1} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Purchase Price (£, optional)">
          <TextInput name="purchasePrice" type="number" step="0.01" defaultValue={p?.purchasePrice} />
        </Field>
        <Field label="Current Value (£, for Net Yield)">
          <TextInput name="currentValue" type="number" step="0.01" defaultValue={p?.currentValue} />
        </Field>
      </div>
      <Checkbox name="hasGas" label={t.property.hasGas} defaultChecked={p?.hasGas ?? true} />
      <Checkbox name="licenceRequired" label={t.property.licenceRequired} defaultChecked={p?.licenceRequired} />
      <Field label={t.common.notes}>
        <TextArea name="notes" defaultValue={p?.notes} />
      </Field>
      <div className="flex gap-3">
        <PrimaryButton>{t.common.save}</PrimaryButton>
        <Link href={cancelHref} className="rounded-md border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">
          {t.common.cancel}
        </Link>
      </div>
    </form>
  );
}
