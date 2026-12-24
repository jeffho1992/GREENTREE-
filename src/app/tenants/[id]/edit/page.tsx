import { notFound } from "next/navigation";
import { updateTenant } from "@/lib/actions";
import { readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import TenantForm from "@/components/TenantForm";

export const dynamic = "force-dynamic";

export default async function EditTenantPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getT();
  const db = readDB();
  const tenant = db.tenants.find((x) => x.id === id);
  if (!tenant) notFound();

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t.tenant.edit}</h1>
      <TenantForm t={t} action={updateTenant} tenant={tenant} />
    </div>
  );
}
