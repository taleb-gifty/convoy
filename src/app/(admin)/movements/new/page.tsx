import Link from "next/link";
import { ArrowRight, CheckCircle2, FileSpreadsheet, FileUp, Sparkles } from "lucide-react";
import { db } from "@/lib/db";
import { prettyDate } from "@/lib/format";
import { createMovement } from "@/server/movements";
import { MessageForm, Submit } from "@/components/forms";
import { Alert, EmptyState, PageHeader, Route } from "@/components/ui";

export const metadata = { title: "New movement" };

export default async function NewMovementPage({ searchParams }: PageProps<"/movements/new">) {
  const sp = await searchParams;
  const fileId = typeof sp.file === "string" ? sp.file : "";
  const [files, cities, vehicles] = await Promise.all([
    db.passengerFile.findMany({
      include: { _count: { select: { rows: true } }, movements: { include: { fromCity: true, toCity: true }, orderBy: { time: "desc" } } },
      orderBy: [{ movementDate: "desc" }, { uploadedAt: "desc" }],
      take: 60,
    }),
    db.city.findMany({ orderBy: { name: "asc" } }),
    db.vehicle.count({ where: { active: true } }),
  ]);
  const selected = files.find((f) => f.id === fileId) ?? files[0];

  // Suggest the reverse of the last movement made from this file (e.g. the evening return).
  const last = selected?.movements[0];
  const tyre = cities.find((c) => c.name === "Tyre");
  const beirut = cities.find((c) => c.name === "Beirut");
  const defFrom = last ? last.toCityId : (tyre?.id ?? cities[0]?.id);
  const defTo = last ? last.fromCityId : (beirut?.id ?? cities[1]?.id);

  const crumbs = [{ href: "/movements", label: "Movements" }];

  if (files.length === 0) {
    return (
      <>
        <PageHeader title="New movement" crumbs={crumbs} />
        <div className="card">
          <EmptyState icon={FileSpreadsheet} title="Upload a passenger file first" action={<Link href="/files" className="btn btn-primary"><FileUp />Upload passenger file</Link>}>
            Each movement is created from a dated passenger list.
          </EmptyState>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader title="New movement" description="Pick the passenger list and the route. Everyone is seated automatically." crumbs={crumbs} />
      <div className="grid gap-6 lg:grid-cols-3">
        <MessageForm action={createMovement} className="space-y-6 lg:col-span-2">
          {vehicles === 0 && <Alert tone="error" title="No active vehicles">Upload the <Link className="underline" href="/vehicles">vehicle file</Link> first.</Alert>}
          {cities.length < 2 && <Alert tone="error" title="Not enough cities">Add at least two <Link className="underline" href="/cities">cities</Link> first.</Alert>}

          <section className="card">
            <h2 className="h2">1. Passenger list</h2>
            <p className="mb-4 text-sm text-slate-500">The file&apos;s date becomes the movement date.</p>
            <input type="hidden" name="fileId" value={selected.id} />
            <div className="grid max-h-80 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {files.map((f) => {
                const on = f.id === selected.id;
                return (
                  <Link
                    key={f.id}
                    href={`/movements/new?file=${f.id}`}
                    scroll={false}
                    replace
                    className={`relative rounded-xl border p-3.5 transition-colors ${on ? "border-brand-500 bg-brand-50/60 ring-1 ring-brand-500" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"}`}
                  >
                    {on && <CheckCircle2 className="absolute top-3 right-3 size-5 text-brand-600" />}
                    <div className="font-semibold text-ink">{prettyDate(f.movementDate)}</div>
                    <div className="mt-0.5 truncate font-mono text-xs text-slate-500">{f.filename}</div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <span className="rounded-full bg-surface px-2 py-0.5 text-slate-600 ring-1 ring-slate-200">{f._count.rows} passengers</span>
                      {f.movements.length > 0 && (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-200">used {f.movements.length}×</span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="card">
            <h2 className="h2">2. Route and time</h2>
            {last ? (
              <p className="mb-4 flex items-center gap-1.5 text-sm text-brand-700">
                <Sparkles className="size-4" />
                Return trip pre-filled: this file already has <Route from={last.fromCity.name} to={last.toCity.name} className="font-medium" /> at {last.time}.
              </p>
            ) : (
              <p className="mb-4 text-sm text-slate-500">Where are they going, and when do they leave?</p>
            )}
            <div className="grid gap-4 sm:grid-cols-[1fr_auto_1fr_10rem] sm:items-end" key={selected.id}>
              <div>
                <label className="label" htmlFor="fromCityId">From</label>
                <select className="input" id="fromCityId" name="fromCityId" defaultValue={defFrom}>
                  {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <ArrowRight className="mb-2.5 hidden size-4 text-slate-400 sm:block" />
              <div>
                <label className="label" htmlFor="toCityId">To</label>
                <select className="input" id="toCityId" name="toCityId" defaultValue={defTo}>
                  {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="time">Departure time</label>
                <input className="input" id="time" name="time" type="time" required defaultValue={last ? "" : "07:00"} />
              </div>
            </div>
          </section>

          <div className="flex justify-end">
            <Submit className="btn btn-primary btn-lg" pendingText="Seating passengers…">Create movement<ArrowRight /></Submit>
          </div>
        </MessageForm>

        <aside className="space-y-4">
          <div className="card bg-slate-50/50">
            <h3 className="text-sm font-semibold text-ink">What happens next</h3>
            <ol className="mt-3 space-y-3 text-sm text-slate-600">
              {[
                `All ${vehicles} active vehicles are added, each with its driver.`,
                "Passengers are spread evenly across the vehicles.",
                "You review the seating, park vehicles you don't need, and finalize.",
                "The boarding officer checks everyone in on the day.",
              ].map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </>
  );
}
