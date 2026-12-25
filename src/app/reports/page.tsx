import Link from "next/link";
import { Badge, Card, Field, SelectInput, StatCard, Table, TextInput, inputCls } from "@/components/ui";
import { buildDataReport, buildFinanceReport } from "@/lib/analytics";
import { fmtGBP, getProperty, getTenant, readDB } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { currentUkTaxYearStart } from "@/lib/uk";

export const dynamic = "force-dynamic";

const DATASETS = [
  { key: "properties", label: "Properties CSV" },
  { key: "tenants", label: "Tenants CSV" },
  { key: "tenancies", label: "Tenancies CSV" },
  { key: "rent", label: "Rent Ledger CSV" },
  { key: "expenses", label: "Expenses CSV" },
  { key: "maintenance", label: "Maintenance CSV" },
  { key: "documents", label: "Documents CSV" },
  { key: "inspections", label: "Inspections CSV" },
] as const;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { from, to } = await searchParams;
  const t = await getT();
  const db = readDB();
  const tenancies = [...db.tenancies].sort((a, b) => b.startDate.localeCompare(a.startDate));
  const fin = buildFinanceReport(db, { from, to });
  const dataRep = buildDataReport(db);

  const labelOf = (ten: (typeof tenancies)[0]) => {
    const prop = getProperty(db, ten.propertyId)?.name ?? "?";
    const names = ten.tenantIds.map((id) => getTenant(db, id)?.name ?? "?").join(", ") || "—";
    return `${prop} — ${names} (${ten.startDate})`;
  };

  const maxMonthlyVal = Math.max(
    1,
    ...fin.monthly.map((m) => Math.max(m.rentCollected, m.expenses, m.rentBilled))
  );
  const finQs = `from=${encodeURIComponent(fin.from)}&to=${encodeURIComponent(fin.to)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {t.reports.title} &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Finance Report, Portfolio Data Report, Statutory PDFs &amp; Raw CSV/JSON Data Exports
          </p>
        </div>
        <Link
          href="/settings"
          className="rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {t.nav.settings} →
        </Link>
      </div>

      {/* SECTION 1: FINANCE REPORT */}
      <Card
        title={`Finance Report (${fin.from} → ${fin.to})`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/v1/reports/finance-report?${finQs}&format=pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Finance PDF
            </a>
            <a
              href={`/api/v1/reports/finance-report?${finQs}&format=csv`}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              Finance CSV
            </a>
            <a
              href={`/api/v1/reports/finance-report?${finQs}&format=json`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              JSON
            </a>
          </div>
        }
      >
        <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-500">{t.reports.fromDate}</label>
            <input type="date" name="from" defaultValue={fin.from} className={`${inputCls} w-auto py-1.5 text-xs`} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-500">{t.reports.toDate}</label>
            <input type="date" name="to" defaultValue={fin.to} className={`${inputCls} w-auto py-1.5 text-xs`} />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            {t.common.filter}
          </button>
        </form>

        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Rent Collected"
            value={fmtGBP(fin.totals.rentCollected)}
            sublabel={`Billed ${fmtGBP(fin.totals.rentBilled)}`}
            tone="positive"
          />
          <StatCard
            label="Collection Rate"
            value={`${fin.totals.collectionRatePct.toFixed(1)}%`}
            sublabel={`Arrears ${fmtGBP(fin.totals.arrears)}`}
            tone={fin.totals.collectionRatePct >= 95 ? "positive" : fin.totals.collectionRatePct >= 80 ? "warning" : "danger"}
          />
          <StatCard
            label="Total Expenses"
            value={fmtGBP(fin.totals.expenses)}
            sublabel={`Allowable ${fmtGBP(fin.totals.allowableExpenses)}`}
          />
          <StatCard
            label="Net Cashflow"
            value={fmtGBP(fin.totals.netCashflow)}
            tone={fin.totals.netCashflow >= 0 ? "positive" : "danger"}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase">
                Monthly Cashflow (Collected vs Expenses)
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-emerald-600" /> Collected
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-rose-500" /> Expenses
                </span>
              </div>
            </div>
            <div className="space-y-2 rounded-lg border border-zinc-100 bg-zinc-50/50 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
              {fin.monthly.slice(-12).map((m) => (
                <div key={m.month} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="tabular-nums col-span-2 font-medium text-zinc-600 dark:text-zinc-400">{m.month}</span>
                  <div className="col-span-7 space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200/70 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${Math.min(100, (m.rentCollected / maxMonthlyVal) * 100)}%` }}
                      />
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200/70 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${Math.min(100, (m.expenses / maxMonthlyVal) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <span
                    className={`tabular-nums col-span-3 text-right font-semibold ${
                      m.netCashflow >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {fmtGBP(m.netCashflow)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase">
              Expenses by Category
            </h3>
            {fin.byCategory.length === 0 ? (
              <p className="text-sm text-zinc-500">No expenses in this period.</p>
            ) : (
              <div className="space-y-3 rounded-lg border border-zinc-100 bg-zinc-50/50 p-3 dark:border-zinc-800 dark:bg-zinc-950/40">
                {fin.byCategory.map((c) => (
                  <div key={c.category}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium capitalize text-zinc-700 dark:text-zinc-300">
                        {c.category.replace("_", " ")} ({c.count})
                      </span>
                      <span className="tabular-nums font-semibold">
                        {fmtGBP(c.amount)} <span className="text-zinc-400">({c.sharePct.toFixed(0)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                      <div className="h-full rounded-full bg-emerald-600" style={{ width: `${Math.min(100, c.sharePct)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {fin.byProperty.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-semibold tracking-wider text-zinc-500 uppercase">
              Property P&amp;L Summary
            </h3>
            <Table head={["Property", "Billed", "Collected", "Rate", "Expenses", "Net Cashflow", "Net Yield"]}>
              {fin.byProperty.map((p) => (
                <tr key={p.propertyId}>
                  <td className="px-3.5 py-2.5 font-medium">{p.propertyName}</td>
                  <td className="tabular-nums px-3.5 py-2.5">{fmtGBP(p.rentBilled)}</td>
                  <td className="tabular-nums px-3.5 py-2.5 text-emerald-700 dark:text-emerald-400">{fmtGBP(p.rentCollected)}</td>
                  <td className="tabular-nums px-3.5 py-2.5">{p.collectionRatePct.toFixed(1)}%</td>
                  <td className="tabular-nums px-3.5 py-2.5">{fmtGBP(p.expenses)}</td>
                  <td
                    className={`tabular-nums px-3.5 py-2.5 font-semibold ${
                      p.netCashflow >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {fmtGBP(p.netCashflow)}
                  </td>
                  <td className="tabular-nums px-3.5 py-2.5">{p.netYieldPct !== null ? `${p.netYieldPct.toFixed(2)}%` : "—"}</td>
                </tr>
              ))}
            </Table>
          </div>
        )}
      </Card>

      {/* SECTION 2: DATA REPORT & ANALYTICS */}
      <Card
        title={`Portfolio Data Report (As of ${dataRep.asOf})`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/api/v1/reports/data-report?format=pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Data Report PDF
            </a>
            <a
              href="/api/v1/reports/data-report?format=csv"
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              Data CSV
            </a>
            <a
              href="/api/v1/reports/data-report?format=json"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              JSON
            </a>
          </div>
        }
      >
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Occupancy Rate"
            value={`${dataRep.portfolio.occupancyRatePct.toFixed(1)}%`}
            sublabel={`${dataRep.portfolio.occupiedProperties}/${dataRep.portfolio.totalProperties} occupied`}
            tone={dataRep.portfolio.occupancyRatePct >= 90 ? "positive" : "warning"}
          />
          <StatCard
            label="Compliance Score"
            value={`${dataRep.compliance.complianceScorePct.toFixed(1)}%`}
            sublabel={`${dataRep.compliance.expiredDocs} expired · ${dataRep.compliance.expiringDocs60d} due 60d`}
            tone={dataRep.compliance.complianceScorePct === 100 ? "positive" : "danger"}
          />
          <StatCard
            label="Arrears Aging"
            value={fmtGBP(dataRep.rentHealth.totalOutstanding)}
            sublabel={`1-30d: ${dataRep.rentHealth.aging.days1to30.count} | 31-60d: ${dataRep.rentHealth.aging.days31to60.count} | 60+d: ${dataRep.rentHealth.aging.daysOver60.count}`}
            tone={dataRep.rentHealth.totalOutstanding > 0 ? "danger" : "positive"}
          />
          <StatCard
            label="Maintenance SLA"
            value={dataRep.maintenance.avgResolutionDays !== null ? `${dataRep.maintenance.avgResolutionDays}d` : "—"}
            sublabel={`${dataRep.maintenance.openTickets} open · ${fmtGBP(dataRep.maintenance.totalSpend)} spend`}
            tone={dataRep.maintenance.highOrEmergencyOpen > 0 ? "warning" : "neutral"}
          />
        </div>

        <Table head={["Property", "Status", "Monthly Rent", "Overdue", "Open Repairs", "Compliance", "Total Expenses"]}>
          {dataRep.propertyMatrix.map((p) => (
            <tr key={p.propertyId}>
              <td className="px-3.5 py-2.5 font-medium">
                {p.propertyName} <span className="text-xs text-zinc-400">{p.postcode}</span>
              </td>
              <td className="px-3.5 py-2.5">
                <Badge color={p.occupied ? "green" : "zinc"}>{p.occupied ? "Occupied" : "Vacant"}</Badge>
              </td>
              <td className="tabular-nums px-3.5 py-2.5">{fmtGBP(p.monthlyRent)}</td>
              <td className={`tabular-nums px-3.5 py-2.5 ${p.overdueAmount > 0 ? "font-semibold text-red-600 dark:text-red-400" : ""}`}>
                {fmtGBP(p.overdueAmount)}
              </td>
              <td className="tabular-nums px-3.5 py-2.5">{p.openRepairs}</td>
              <td className="px-3.5 py-2.5">
                <Badge color={p.complianceIssues === 0 ? "green" : "red"}>
                  {p.complianceIssues === 0 ? "OK" : `${p.complianceIssues} issue(s)`}
                </Badge>
              </td>
              <td className="tabular-nums px-3.5 py-2.5">{fmtGBP(p.totalExpenses)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      {/* SECTION 3: RAW DATA EXPORT CENTER */}
      <Card
        title="Raw Data Export Center (CSV & Full JSON Backup)"
        actions={
          <a
            href="/api/v1/reports/data-export?dataset=all"
            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
          >
            Full Portfolio JSON Backup
          </a>
        }
      >
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {DATASETS.map((d) => (
            <a
              key={d.key}
              href={`/api/v1/reports/data-export?dataset=${d.key}`}
              className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2.5 text-xs font-semibold text-zinc-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-800 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-200"
            >
              <span>{d.label}</span>
              <span className="text-zinc-400">↓</span>
            </a>
          ))}
        </div>
      </Card>

      {/* SECTION 4: TENANCY & STATUTORY DOCUMENTS */}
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
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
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
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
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
            className="inline-block rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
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
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              {t.finance.exportPdf}
            </a>
            <a
              href={`/api/v1/reports/tax-summary?taxYearStart=${currentUkTaxYearStart()}&format=csv`}
              className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {t.finance.exportCsv}
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
}
