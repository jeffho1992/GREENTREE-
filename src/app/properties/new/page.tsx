import { createProperty } from "@/lib/actions";
import { getT } from "@/lib/i18n";
import PropertyForm from "@/components/PropertyForm";

export const dynamic = "force-dynamic";

export default async function NewPropertyPage() {
  const t = await getT();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t.property.add}</h1>
      <PropertyForm t={t} action={createProperty} cancelHref="/properties" />
    </div>
  );
}
