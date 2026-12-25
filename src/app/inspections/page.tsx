import { Badge, Card, inputCls } from "@/components/ui";
import { getProperty, readDB, today } from "@/lib/db";
import { getT } from "@/lib/i18n";
import { createInspection, deleteInspection } from "@/lib/actions";

export const dynamic = "force-dynamic";

export default async function InspectionsPage() {
  const db = readDB();
  const t = await getT();
  const inspections = [...db.inspections].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">{t.inspections.title}</h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Check-in / Routine / Check-out condition logs, meter readings &amp; key handover records
        </p>
      </div>

      <Card title={t.inspections.add}>
        <form action={createInspection} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <select name="propertyId" required className={inputCls}>
            <option value="">{t.tenancy.selectProperty}</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select name="type" defaultValue="check_in" className={inputCls}>
            <option value="check_in">{t.inspections.checkIn}</option>
            <option value="routine">{t.inspections.routine}</option>
            <option value="check_out">{t.inspections.checkOut}</option>
          </select>
          <input name="date" type="date" defaultValue={today()} className={inputCls} />
          <input name="gasMeter" placeholder="Gas meter reading" className={inputCls} />
          <input name="electricMeter" placeholder="Electric meter reading" className={inputCls} />
          <input name="waterMeter" placeholder="Water meter reading" className={inputCls} />
          <input name="keysHandedOver" placeholder="Keys handed over (e.g. 2 front, 1 patio)" className={`${inputCls} md:col-span-2`} />
          <input name="inspector" placeholder="Inspector name" className={inputCls} />
          <textarea
            name="roomsText"
            rows={4}
            placeholder={"Room | Condition (excellent/good/fair/poor) | Notes (one per line)\nLiving Room | good | Clean carpets, freshly painted\nKitchen | good | Oven & hob tested"}
            className={`${inputCls} md:col-span-3`}
          />
          <input name="overallNotes" placeholder="Overall summary / deposit deduction notes" className={`${inputCls} md:col-span-2`} />
          <button
            type="submit"
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-800"
          >
            {t.common.add}
          </button>
        </form>
      </Card>

      <div className="space-y-3">
        {inspections.length === 0 ? (
          <Card>
            <p className="text-sm text-zinc-500">{t.inspections.empty}</p>
          </Card>
        ) : (
          inspections.map((insp) => {
            const prop = getProperty(db, insp.propertyId);
            return (
              <Card
                key={insp.id}
                title={prop?.name ?? "—"}
                subtitle={`${insp.date}${insp.inspector ? ` · Inspector: ${insp.inspector}` : ""}`}
                actions={
                  <div className="flex items-center gap-2">
                    <Badge color={insp.type === "check_in" ? "green" : insp.type === "check_out" ? "amber" : "blue"}>
                      {insp.type.replace("_", " ")}
                    </Badge>
                    <a
                      href={`/api/v1/reports/inspection?inspectionId=${insp.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      {t.inspections.reportPdf}
                    </a>
                    <form action={deleteInspection}>
                      <input type="hidden" name="id" value={insp.id} />
                      <button
                        type="submit"
                        className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        {t.common.delete}
                      </button>
                    </form>
                  </div>
                }
              >
                <div className="flex flex-wrap gap-4 text-xs text-zinc-600 dark:text-zinc-400">
                  <span>Gas: <strong className="text-zinc-900 dark:text-zinc-100">{insp.gasMeter || "—"}</strong></span>
                  <span>Electric: <strong className="text-zinc-900 dark:text-zinc-100">{insp.electricMeter || "—"}</strong></span>
                  <span>Water: <strong className="text-zinc-900 dark:text-zinc-100">{insp.waterMeter || "—"}</strong></span>
                  <span>Keys: <strong className="text-zinc-900 dark:text-zinc-100">{insp.keysHandedOver || "—"}</strong></span>
                </div>
                {insp.rooms.length > 0 && (
                  <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                    {insp.rooms.map((r, i) => (
                      <div key={i} className="rounded-lg border border-zinc-100 bg-zinc-50/70 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950/50">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{r.room}</span>{" "}
                        <span className="text-zinc-500">({r.condition})</span>
                        {r.notes ? ` — ${r.notes}` : ""}
                      </div>
                    ))}
                  </div>
                )}
                {insp.overallNotes && <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">{insp.overallNotes}</p>}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
