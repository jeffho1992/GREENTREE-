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
        <h1 className="text-2xl font-bold">{t.inspections.title}</h1>
        <p className="text-sm text-neutral-500">
          Check-in / Routine / Check-out condition logs, meter readings &amp; key handover records
        </p>
      </div>

      <section className="rounded-lg border bg-white p-4">
        <h2 className="mb-3 font-semibold">{t.inspections.add}</h2>
        <form action={createInspection} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <select name="propertyId" required className="rounded border px-2.5 py-1.5 text-sm">
            <option value="">{t.tenancy.selectProperty}</option>
            {db.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select name="type" defaultValue="check_in" className="rounded border px-2.5 py-1.5 text-sm">
            <option value="check_in">{t.inspections.checkIn}</option>
            <option value="routine">{t.inspections.routine}</option>
            <option value="check_out">{t.inspections.checkOut}</option>
          </select>
          <input name="date" type="date" defaultValue={today()} className="rounded border px-2.5 py-1.5 text-sm" />
          <input name="gasMeter" placeholder="Gas meter reading" className="rounded border px-2.5 py-1.5 text-sm" />
          <input name="electricMeter" placeholder="Electric meter reading" className="rounded border px-2.5 py-1.5 text-sm" />
          <input name="waterMeter" placeholder="Water meter reading" className="rounded border px-2.5 py-1.5 text-sm" />
          <input name="keysHandedOver" placeholder="Keys handed over (e.g. 2 front, 1 patio)" className="rounded border px-2.5 py-1.5 text-sm md:col-span-2" />
          <input name="inspector" placeholder="Inspector name" className="rounded border px-2.5 py-1.5 text-sm" />
          <textarea
            name="roomsText"
            rows={4}
            placeholder={"Room | Condition (excellent/good/fair/poor) | Notes (one per line)\nLiving Room | good | Clean carpets, freshly painted\nKitchen | good | Oven & hob tested"}
            className="rounded border px-2.5 py-1.5 text-sm md:col-span-3"
          />
          <input name="overallNotes" placeholder="Overall summary / deposit deduction notes" className="rounded border px-2.5 py-1.5 text-sm md:col-span-2" />
          <button type="submit" className="rounded bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800">
            {t.common.add}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        {inspections.length === 0 ? (
          <div className="rounded-lg border bg-white p-6 text-sm text-neutral-500">{t.inspections.empty}</div>
        ) : (
          inspections.map((insp) => {
            const prop = getProperty(db, insp.propertyId);
            return (
              <div key={insp.id} className="rounded-lg border bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold">{prop?.name ?? "—"}</span>
                    <span className="ml-2 rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                      {insp.type.replace("_", " ")}
                    </span>
                    <span className="ml-2 text-xs text-neutral-500">{insp.date}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/api/v1/reports/inspection?inspectionId=${insp.id}`}
                      className="rounded bg-emerald-700 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                    >
                      {t.inspections.reportPdf}
                    </a>
                    <form action={deleteInspection}>
                      <input type="hidden" name="id" value={insp.id} />
                      <button type="submit" className="rounded border px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                        {t.common.delete}
                      </button>
                    </form>
                  </div>
                </div>
                <p className="mt-2 text-xs text-neutral-600">
                  Gas: {insp.gasMeter || "—"} · Electric: {insp.electricMeter || "—"} · Water: {insp.waterMeter || "—"} · Keys: {insp.keysHandedOver || "—"}
                </p>
                {insp.rooms.length > 0 && (
                  <div className="mt-2 grid grid-cols-1 gap-1.5 md:grid-cols-2">
                    {insp.rooms.map((r, i) => (
                      <div key={i} className="rounded bg-neutral-50 px-2.5 py-1.5 text-xs">
                        <span className="font-medium">{r.room}</span> ({r.condition})
                        {r.notes ? ` — ${r.notes}` : ""}
                      </div>
                    ))}
                  </div>
                )}
                {insp.overallNotes && <p className="mt-2 text-xs text-neutral-500">{insp.overallNotes}</p>}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
