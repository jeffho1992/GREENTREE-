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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.finance.title}</h1>
          <p className="text-sm text-neutral-500">
            {t.finance.taxYear}: {summary.label} ({summary.from} → {summary.to})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form method="get" className="flex items-center gap-2">
            <select name="taxYear" defaultValue={String(yr)} className="rounded border px-2.5 py-1.5 text-sm">
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}/{String(y + 1).slice(-2)}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded border bg-white px-3 py-1.5 text-sm hover:bg-neutral-50">
              {t.common.filter}
            </button>
          </form>
          <a
            href={`/api/v1/reports/tax-summary?taxYearStart=${yr}&format=pdf`}
            className="rounded bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-800"
          >
            {t.finance.exportPdf}
          </a>
          <a
            href={`/api/v1/reports/tax-summary?taxYearStart=${yr}&format=csv`}
            className="rounded border bg-white px-3 py-1.5 text-sm font-medium hover:bg-neutral-50"
          >
            {t.finance.exportCsv}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-lg border bg-white p-4">
          <div className="text-xs text-neutral-500">{t.finance.rentCollected}</div>
          <div className="mt-1 text-xl font-bold text-emerald-700">{fmtGBP(summary.totalRentCollected)}</div>
        </div>
        <div className="rounded-lg border bg-white p-4">
          <div className="text-xs text-neutral-500">{t.finance.totalExpenses}</div>
          <div className="mt-1 text-xl font-bold">{fmtGBP(summary.totalExpenses)}</div>
        </div>
        <div className="rounded-lg border bg-white p-4">
          <div className="text-xs text-neutral-500">{t.finance.allowableExpenses}</div>
          <div className="mt-1 text-xl font-bold">{fmtGBP(summary.totalAllowableExpenses)}</div>
        </div>
        <div className="rounded-lg border bg-white p-4">
          <div className="text-xs text-neutral-500">{t.finance.netProfit}</div>
          <div className={`mt-1 text-xl font-bold ${summary.netTaxableProfit >= 0 ? "text-emerald-700" : "text-red-600"}`}>
            {fmtGBP(summary.netTaxableProfit)}
          </div>
        </div>
      </div>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">{t.finance.propertyYield}</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b text-xs text-neutral-500">
              <tr>
                <th className="py-2">{t.property.title}</th>
                <th className="py-2">Value</th>
                <th className="py-2">{t.finance.rentCollected}</th>
                <th className="py-2">{t.finance.totalExpenses}</th>
                <th className="py-2">Net</th>
                <th className="py-2">{t.finance.grossYield}</th>
                <th className="py-2">{t.finance.netYield}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {summary.byProperty.map((p) => (
                <tr key={p.propertyId}>
                  <td className="py-2 font-medium">{p.propertyName}</td>
                  <td className="py-2">{p.propertyValue ? fmtGBP(p.propertyValue) : "—"}</td>
                  <td className="py-2 text-emerald-700">{fmtGBP(p.rentCollected)}</td>
                  <td className="py-2">{fmtGBP(p.expensesTotal)}</td>
                  <td className={`py-2 font-medium ${p.netProfit >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                    {fmtGBP(p.netProfit)}
                  </td>
                  <td className="py-2">{p.grossYieldPct !== null ? `${p.grossYieldPct}%` : "—"}</td>
                  <td className="py-2">{p.netYieldPct !== null ? `${p.netYieldPct}%` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">{t.finance.addExpense}</h2>
        <form action={createExpense} className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select name="propertyId" required className="rounded border px-2.5 py-1.5 text-sm">
            <option value="">{t.tenancy.selectProperty}</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select name="category" defaultValue="repairs" className="rounded border px-2.5 py-1.5 text-sm">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace("_", " ")}
              </option>
            ))}
          </select>
          <input name="amount" type="number" step="0.01" required placeholder="Amount (£)" className="rounded border px-2.5 py-1.5 text-sm" />
          <input name="date" type="date" defaultValue={today()} className="rounded border px-2.5 py-1.5 text-sm" />
          <input name="description" required placeholder="Description (e.g. Annual CP12 certificate)" className="rounded border px-2.5 py-1.5 text-sm md:col-span-2" />
          <input name="vendor" placeholder="Vendor / Payee" className="rounded border px-2.5 py-1.5 text-sm" />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" name="allowableForTax" defaultChecked />
              Tax allowable
            </label>
            <button type="submit" className="rounded bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800">
              {t.common.add}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-lg border bg-white">
        {expenses.length === 0 ? (
          <p className="p-6 text-sm text-neutral-500">{t.finance.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-xs text-neutral-500">
                <tr>
                  <th className="px-4 py-2">{t.common.date}</th>
                  <th className="px-4 py-2">{t.property.title}</th>
                  <th className="px-4 py-2">Category</th>
                  <th className="px-4 py-2">Description</th>
                  <th className="px-4 py-2">{t.common.amount}</th>
                  <th className="px-4 py-2">Tax</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-2">{e.date}</td>
                    <td className="px-4 py-2">{getProperty(db, e.propertyId)?.name ?? "—"}</td>
                    <td className="px-4 py-2">{e.category.replace("_", " ")}</td>
                    <td className="px-4 py-2">
                      {e.description}
                      {e.vendor ? <span className="ml-1 text-xs text-neutral-500">({e.vendor})</span> : null}
                    </td>
                    <td className="px-4 py-2 font-medium">{fmtGBP(e.amount)}</td>
                    <td className="px-4 py-2 text-xs">{e.allowableForTax ? "Allowable" : "Non-allowable"}</td>
                    <td className="px-4 py-2 text-right">
                      <form action={deleteExpense}>
                        <input type="hidden" name="id" value={e.id} />
                        <button type="submit" className="text-xs text-red-600 hover:underline">
                          {t.common.delete}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
