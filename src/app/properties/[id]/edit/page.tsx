import { notFound } from "next/navigation";
import { updateProperty } from "@/lib/actions";
import { readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import PropertyForm from "@/components/PropertyForm";

export const dynamic = "force-dynamic";

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const db = readDB();
  const p = db.properties.find((x) => x.id === id);
  if (!p) notFound();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t.property.edit}</h1>
      <PropertyForm t={t} action={updateProperty} property={p} cancelHref={`/properties/${p.id}`} />
    </div>
  );
}
