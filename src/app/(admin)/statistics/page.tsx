import Link from "next/link";
import { CalendarCheck, Percent, ShieldAlert, Users, UserRoundCheck } from "lucide-react";
import { db } from "@/lib/db";
import { dateFromYmd, todayYmd, ymd } from "@/lib/format";
import { CATEGORY_LABEL, INCIDENT_CATEGORIES } from "@/lib/incidents";
import { addDays, lastWeeks, uniquePeople, weeklyStats, type WeekStats } from "@/lib/stats";
import { completedMovements } from "@/server/reportData";
import { IncidentList } from "@/components/IncidentList";
import { PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "Statistics" };

const RANGES = [4, 8, 12, 26, 52] as const;

const weekLabel = (start: string) => {
  const d = new Date(`${start}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
};
const weekRange = (start: string) => `${weekLabel(start)} – ${weekLabel(addDays(start, 6))}`;

export default async function StatisticsPage({ searchParams }: PageProps<"/statistics">) {
  const sp = await searchParams;
  const count = RANGES.find((r) => String(r) === sp.weeks) ?? 12;
  const today = todayYmd();
  const weeks = lastWeeks(today, count);
  const from = weeks[0];
  const to = addDays(weeks[weeks.length - 1], 6);

  const [movements, incidents] = await Promise.all([
    completedMovements(from, to),
    db.incident.findMany({
      where: { movement: { date: { gte: dateFromYmd(from), lte: dateFromYmd(to) } } },
      include: { movement: { include: { fromCity: true, toCity: true } } },
      orderBy: { occurredAt: "desc" },
    }),
  ]);

  const stats = weeklyStats(
    weeks,
    movements,
    incidents.map((i) => ({ date: ymd(i.movement.date), severity: i.severity })),
  );
  const total = stats.reduce(
    (t, w) => ({
      convoys: t.convoys + w.convoys,
      people: t.people + w.people,
      planned: t.planned + w.planned,
      vehicleTrips: t.vehicleTrips + w.vehicleTrips,
      incidents: t.incidents + w.incidents,
      serious: t.serious + w.seriousIncidents,
    }),
    { convoys: 0, people: 0, planned: 0, vehicleTrips: 0, incidents: 0, serious: 0 },
  );
  const activeWeeks = stats.filter((w) => w.convoys > 0).length;
  const avgPeople = activeWeeks ? Math.round(total.people / activeWeeks) : 0;
  const attendance = total.planned ? Math.round((total.people / total.planned) * 100) : null;
  const byCategory = INCIDENT_CATEGORIES.map((c) => ({ c, n: incidents.filter((i) => i.category === c).length })).filter((x) => x.n > 0);
  const maxCat = Math.max(1, ...byCategory.map((x) => x.n));

  return (
    <>
      <PageHeader
        title="Statistics"
        description={`Completed convoys from ${weekLabel(from)} to ${weekLabel(to)}. Weeks run Monday to Sunday.`}
        actions={
          <nav className="segmented" aria-label="Time range">
            {RANGES.map((r) => (
              <Link key={r} href={`/statistics?weeks=${r}`} aria-current={r === count ? "page" : undefined} scroll={false}>
                {r === 52 ? "1 year" : `${r} weeks`}
              </Link>
            ))}
          </nav>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="People transported" value={total.people.toLocaleString("en-GB")} icon={Users} hint="Boarded, drivers included" />
        <StatCard label="Different people" value={uniquePeople(movements)} icon={UserRoundCheck} tone="slate" hint="Each person counted once" />
        <StatCard label="Weekly average" value={avgPeople} icon={Users} tone="slate" hint={`Over ${activeWeeks} week${activeWeeks === 1 ? "" : "s"} with convoys`} />
        <StatCard label="Convoys" value={total.convoys} icon={CalendarCheck} tone="green" hint={`${total.vehicleTrips} vehicle trips`} />
        <StatCard label="Attendance" value={attendance === null ? "—" : `${attendance}%`} icon={Percent} tone="amber" hint="Boarded of planned" />
        <StatCard label="Incidents" value={total.incidents} icon={ShieldAlert} tone="red" hint={total.serious ? `${total.serious} serious` : "None serious"} />
      </div>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <WeekChart title="People transported per week" stats={stats} pick={(w) => w.people} unit="people" />
        <WeekChart title="Convoys per week" stats={stats} pick={(w) => w.convoys} unit="convoys" />
      </div>

      <section className="card-flush mb-6">
          <div className="card-header"><h2 className="h2">Week by week</h2></div>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Week</th><th className="num">Convoys</th><th className="num">Vehicle trips</th><th className="num">People</th>
                  <th className="num">Passengers</th><th className="num">Absent</th><th className="num">Attendance</th><th className="num">Incidents</th>
                </tr>
              </thead>
              <tbody>
                {[...stats].reverse().map((w) => (
                  <tr key={w.start} className={w.convoys === 0 && w.incidents === 0 ? "text-slate-400" : ""}>
                    <td className="whitespace-nowrap font-medium">{weekRange(w.start)}</td>
                    <td className="num">{w.convoys}</td>
                    <td className="num">{w.vehicleTrips}</td>
                    <td className="num font-semibold">{w.people}</td>
                    <td className="num">{w.passengers}</td>
                    <td className="num">{w.absent}</td>
                    <td className="num">{w.planned ? `${Math.round((w.people / w.planned) * 100)}%` : "—"}</td>
                    <td className="num">
                      {w.incidents ? (
                        <span className={w.seriousIncidents ? "font-semibold text-red-700" : "text-amber-700"}>
                          {w.incidents}{w.seriousIncidents ? ` (${w.seriousIncidents} serious)` : ""}
                        </span>
                      ) : "0"}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num">{total.convoys}</td>
                  <td className="num">{total.vehicleTrips}</td>
                  <td className="num">{total.people}</td>
                  <td className="num">{stats.reduce((s, w) => s + w.passengers, 0)}</td>
                  <td className="num">{stats.reduce((s, w) => s + w.absent, 0)}</td>
                  <td className="num">{attendance === null ? "—" : `${attendance}%`}</td>
                  <td className="num">{total.incidents}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card-flush h-fit">
          <div className="card-header"><h2 className="h2">Incidents by type</h2></div>
          {byCategory.length === 0 ? (
            <p className="px-5 py-4 text-sm text-slate-500">No incidents in this period.</p>
          ) : (
            <ul className="space-y-3 p-5">
              {byCategory.map(({ c, n }) => (
                <li key={c}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-ink">{CATEGORY_LABEL[c]}</span>
                    <span className="font-semibold tabular-nums text-ink">{n}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-slate-500" style={{ width: `${(n / maxCat) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      <section className="card-flush xl:col-span-2">
        <div className="card-header">
          <h2 className="h2">Incidents{incidents.length > 0 && <span className="ml-2 text-sm font-normal text-slate-500">{incidents.length}</span>}</h2>
          <span className="text-xs text-slate-500">Report incidents from a movement&apos;s page or the check-in screen.</span>
        </div>
        <IncidentList
          canDelete
          empty="No incidents reported in this period."
          items={incidents.map((i) => ({
            ...i,
            movement: { id: i.movement.id, date: i.movement.date, time: i.movement.time, from: i.movement.fromCity.name, to: i.movement.toCity.name },
          }))}
        />
      </section>
      </div>
    </>
  );
}

/** One measure per week as bars, with a hover tooltip per bar and the value above the tallest and latest bars. */
function WeekChart({ title, stats, pick, unit }: { title: string; stats: WeekStats[]; pick: (w: WeekStats) => number; unit: string }) {
  const values = stats.map(pick);
  const max = Math.max(...values);
  const top = niceMax(Math.max(max, 4));
  const last = values.length - 1;
  const labelEvery = stats.length > 26 ? 8 : stats.length > 12 ? 4 : stats.length > 8 ? 2 : 1;

  return (
    <section className="card">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="h2">{title}</h2>
        <span className="text-xs text-slate-500">This week: <b className="text-ink tabular-nums">{values[last]}</b></span>
      </div>
      <div className="relative h-52">
        {/* Gridlines */}
        {[0, 0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: 32 + f * 176 - 6 }}>
            <span className="w-8 shrink-0 text-right text-[10px] text-slate-400 tabular-nums">{Math.round(top * f)}</span>
            <span className="h-px flex-1 bg-slate-100" />
          </div>
        ))}
        <div className="absolute inset-y-0 right-0 left-10 flex items-end gap-[2px]">
          {stats.map((w, i) => {
            const v = values[i];
            const h = (v / top) * 176;
            const showValue = v > 0 && (i === last || v === max) && stats.length <= 26;
            return (
              <div key={w.start} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                {/* Tooltip */}
                <div className="pointer-events-none absolute bottom-full z-10 mb-1 hidden -translate-y-2 rounded-lg border border-slate-200 bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap text-ink shadow-lg group-hover:block">
                  <div className="font-semibold">{weekRange(w.start)}</div>
                  <div className="text-slate-600"><b className="text-ink tabular-nums">{v}</b> {unit}</div>
                </div>
                <div className="flex w-full flex-col items-center justify-end" style={{ height: 176 }}>
                  {showValue && <span className="mb-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">{v}</span>}
                  <div
                    className={`w-full max-w-10 rounded-t-[4px] transition-opacity group-hover:opacity-80 ${i === last ? "bg-brand-600 dark:bg-brand-500" : "bg-brand-600/70 dark:bg-brand-500/70"}`}
                    style={{ height: v > 0 ? Math.max(2, h) : 0 }}
                  />
                </div>
                <div className="flex h-8 items-start pt-1.5 text-[10px] whitespace-nowrap text-slate-500">
                  {(last - i) % labelEvery === 0 ? weekLabel(w.start) : ""}
                </div>
                {/* Wider hit target than the bar */}
                <span className="absolute inset-0" aria-label={`${weekRange(w.start)}: ${v} ${unit}`} role="img" />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function niceMax(n: number) {
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 4, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}
