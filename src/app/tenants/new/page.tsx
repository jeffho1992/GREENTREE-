import { createTenant } from "@/lib/actions";
import { getT } from "@/lib/i18n";
import TenantForm from "@/components/TenantForm";

export const dynamic = "force-dynamic";

export default async function NewTenantPage() {
  const t = await getT();
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">{t.tenant.add}</h1>
      <TenantForm t={t} action={createTenant} />
    </div>
  );
}
