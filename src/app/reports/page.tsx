import Link from "next/link";
import { Card, Field, SelectInput, TextInput } from "@/components/ui";
import { getProperty, getTenant, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { currentUkTaxYearStart } from "@/lib/uk";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const t = await getT();
  const db = readDB();
  const tenancies = [...db.tenancies].sort((a, b) => b.startDate.localeCompare(a.startDate));

  const labelOf = (ten: (typeof tenancies)[0]) => {
    const prop = getProperty(db, ten.propertyId)?.name ?? "?";
    const names = ten.tenantIds.map((id) => getTenant(db, id)?.name ?? "?").join(", ") || "—";
    return `${prop} — ${names} (${ten.startDate})`;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.reports.title}</h1>
        <Link href="/settings" className="text-sm text-green-800 hover:underline dark:text-green-400">
          {t.nav.settings} →
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t.reports.astTitle}>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">{t.reports.astDesc}</p>
          {tenancies.length === 0 ? (
            <p className="text-sm text-zinc-500">{t.reports.noTenancies}</p>
          ) : (
            <form action="/api/v1/reports/tenancy-agreement" method="GET" target="_blank" className="flex flex-col gap-3">
              <Field label={t.reports.selectTenancy}>
                <SelectInput name="tenancyId" required defaultValue={tenancies[0]?.id ?? ""}>
                  {tenancies.map((ten) => (
                    <option key={ten.id} value={ten.id}>
                      {labelOf(ten)}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <div>
                <button
                  type="submit"
                  className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
                >
                  {t.reports.downloadPdf}
                </button>
              </div>
            </form>
          )}
        </Card>

        <Card title={t.reports.rentStatementTitle}>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">{t.reports.rentStatementDesc}</p>
          {tenancies.length === 0 ? (
            <p className="text-sm text-zinc-500">{t.reports.noTenancies}</p>
          ) : (
            <form action="/api/v1/reports/rent-statement" method="GET" target="_blank" className="flex flex-col gap-3">
              <Field label={t.reports.selectTenancy}>
                <SelectInput name="tenancyId" required defaultValue={tenancies[0]?.id ?? ""}>
                  {tenancies.map((ten) => (
                    <option key={ten.id} value={ten.id}>
                      {labelOf(ten)}
                    </option>
                  ))}
                </SelectInput>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t.reports.fromDate}>
                  <TextInput name="from" type="date" />
                </Field>
                <Field label={t.reports.toDate}>
                  <TextInput name="to" type="date" />
                </Field>
              </div>
              <div>
                <button
                  type="submit"
                  className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
                >
                  {t.reports.downloadPdf}
                </button>
              </div>
            </form>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={t.reports.portfolioTitle}>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">{t.reports.portfolioDesc}</p>
          <a
            href="/api/v1/reports/portfolio-summary"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
          >
            {t.reports.downloadPdf}
          </a>
        </Card>

        <Card title={t.finance.taxYear}>
          <p className="mb-4 text-sm text-zinc-600 dark:text-zinc-400">
            HMRC Self-Assessment rental income, allowable expenses &amp; per-property yield (6 Apr – 5 Apr).
          </p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/v1/reports/tax-summary?taxYearStart=${currentUkTaxYearStart()}&format=pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-green-700 px-4 py-2 text-sm font-medium text-white hover:bg-green-800"
            >
              {t.finance.exportPdf}
            </a>
            <a
              href={`/api/v1/reports/tax-summary?taxYearStart=${currentUkTaxYearStart()}&format=csv`}
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-700"
            >
              {t.finance.exportCsv}
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}
