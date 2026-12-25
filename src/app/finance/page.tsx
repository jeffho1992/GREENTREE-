import { Badge, Card, StatCard, Table, inputCls } from "@/components/ui";
import { fmtGBP, getProperty, readDB, today } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { computeTaxYearSummary, currentUkTaxYearStart } from "@/lib/uk";
import { createExpense, deleteExpense } from "@/lib/actions";

export const dynamic = "force-dynamic";

const CATEGORIES = [
  "repairs",
  "insurance",
  "certificates",
  "mortgage_interest",
  "licence",
  "management",
  "utilities",
  "other",
] as const;

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ taxYear?: string }>;
}) {
  const { taxYear } = await searchParams;
  const db = readDB();
  const t = await getT();
  const defaultYr = currentUkTaxYearStart();
  const yr = Number(taxYear) > 2000 ? Number(taxYear) : defaultYr;
  const summary = computeTaxYearSummary(db, yr);

  const expenses = db.expenses
    .filter((e) => e.date >= summary.from && e.date <= summary.to)
    .sort((a, b) => b.date.localeCompare(a.date));

  const yearOptions = [defaultYr + 1, defaultYr, defaultYr - 1, defaultYr - 2];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.finance.title}</h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {t.finance.taxYear}: {summary.label} ({summary.from} → {summary.to})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form method="get" className="flex items-center gap-2">
            <select name="taxYear" defaultValue={String(yr)} className={`${inputCls} w-auto py-1.5 text-xs`}>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}/{String(y + 1).slice(-2)}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              {t.common.filter}
            </button>
          </form>
          <a
            href={`/api/v1/reports/tax-summary?taxYearStart=${yr}&format=pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
          >
            {t.finance.exportPdf}
          </a>
          <a
            href={`/api/v1/reports/tax-summary?taxYearStart=${yr}&format=csv`}
            className="rounded-lg border border-zinc-200 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-700 shadow-2xs hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {t.finance.exportCsv}
          </a>
          <a
            href="/api/v1/reports/finance-report?format=pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
          >
            Finance Report PDF
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard label={t.finance.rentCollected} value={fmtGBP(summary.totalRentCollected)} tone="positive" />
        <StatCard label={t.finance.totalExpenses} value={fmtGBP(summary.totalExpenses)} />
        <StatCard label={t.finance.allowableExpenses} value={fmtGBP(summary.totalAllowableExpenses)} />
        <StatCard
          label={t.finance.netProfit}
          value={fmtGBP(summary.netTaxableProfit)}
          tone={summary.netTaxableProfit >= 0 ? "positive" : "danger"}
        />
      </div>

      <Card title={t.finance.propertyYield}>
        <Table
          head={[
            t.property.title,
            "Value",
            t.finance.rentCollected,
            t.finance.totalExpenses,
            "Net",
            t.finance.grossYield,
            t.finance.netYield,
          ]}
        >
          {summary.byProperty.map((p) => (
            <tr key={p.propertyId}>
              <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">{p.propertyName}</td>
              <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">
                {p.propertyValue ? fmtGBP(p.propertyValue) : "—"}
              </td>
              <td className="tabular-nums px-3.5 py-2.5 font-medium text-emerald-700 dark:text-emerald-400">
                {fmtGBP(p.rentCollected)}
              </td>
              <td className="tabular-nums px-3.5 py-2.5 text-zinc-700 dark:text-zinc-300">{fmtGBP(p.expensesTotal)}</td>
              <td
                className={`tabular-nums px-3.5 py-2.5 font-semibold ${
                  p.netProfit >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                }`}
              >
                {fmtGBP(p.netProfit)}
              </td>
              <td className="tabular-nums px-3.5 py-2.5">{p.grossYieldPct !== null ? `${p.grossYieldPct}%` : "—"}</td>
              <td className="tabular-nums px-3.5 py-2.5">{p.netYieldPct !== null ? `${p.netYieldPct}%` : "—"}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title={t.finance.addExpense}>
        <form action={createExpense} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select name="propertyId" required className={inputCls}>
            <option value="">{t.tenancy.selectProperty}</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select name="category" defaultValue="repairs" className={inputCls}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace("_", " ")}
              </option>
            ))}
          </select>
          <input name="amount" type="number" step="0.01" required placeholder="Amount (£)" className={inputCls} />
          <input name="date" type="date" defaultValue={today()} className={inputCls} />
          <input name="description" required placeholder="Description (e.g. Annual CP12 certificate)" className={`${inputCls} md:col-span-2`} />
          <input name="vendor" placeholder="Vendor / Payee" className={inputCls} />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300">
              <input type="checkbox" name="allowableForTax" defaultChecked className="accent-emerald-700" />
              Tax allowable
            </label>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-emerald-800"
            >
              {t.common.add}
            </button>
          </div>
        </form>
      </Card>

      <Card title={`Expenses (${expenses.length})`}>
        {expenses.length === 0 ? (
          <p className="text-sm text-zinc-500">{t.finance.empty}</p>
        ) : (
          <Table head={[t.common.date, t.property.title, "Category", "Description", t.common.amount, "Tax", ""]}>
            {expenses.map((e) => (
              <tr key={e.id}>
                <td className="tabular-nums px-3.5 py-2.5 text-zinc-600 dark:text-zinc-400">{e.date}</td>
                <td className="px-3.5 py-2.5 font-medium text-zinc-900 dark:text-zinc-100">
                  {getProperty(db, e.propertyId)?.name ?? "—"}
                </td>
                <td className="px-3.5 py-2.5">
                  <Badge color="zinc">{e.category.replace("_", " ")}</Badge>
                </td>
                <td className="px-3.5 py-2.5">
                  {e.description}
                  {e.vendor ? <span className="ml-1 text-xs text-zinc-500">({e.vendor})</span> : null}
                </td>
                <td className="tabular-nums px-3.5 py-2.5 font-semibold">{fmtGBP(e.amount)}</td>
                <td className="px-3.5 py-2.5">
                  <Badge color={e.allowableForTax ? "green" : "zinc"}>{e.allowableForTax ? "Allowable" : "Non-allowable"}</Badge>
                </td>
                <td className="px-3.5 py-2.5 text-right">
                  <form action={deleteExpense}>
                    <input type="hidden" name="id" value={e.id} />
                    <button type="submit" className="text-xs font-medium text-red-600 hover:underline dark:text-red-400">
                      {t.common.delete}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
