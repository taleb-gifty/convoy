import Link from "next/link";
import { Archive, Bus, CalendarCheck, Database, Download, FileDown, FileSpreadsheet, Percent, UserX, Users } from "lucide-react";
import { monthlyReport } from "@/lib/report";
import { Avatar, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { prettyDate, todayYmd } from "@/lib/format";
import { completedMovements, monthBounds, routeOptions } from "@/server/reportData";
import { blobStore } from "@/server/backup";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const month = typeof sp.month === "string" && monthBounds(sp.month) ? sp.month : todayYmd().slice(0, 7);
  const route = typeof sp.route === "string" ? sp.route : "";
  const b = monthBounds(month)!;
  const [routes, movements] = await Promise.all([routeOptions(), completedMovements(b.from, b.to, route || undefined)]);
  const r = monthlyReport(movements);
  const qs = new URLSearchParams({ month, ...(route ? { route } : {}) }).toString();

  return (
    <>
      <PageHeader
        title="Reports"
        description="Only movements where onboarding was finished are counted."
        actions={<a className="btn btn-primary" href={`/api/reports/monthly?${qs}`} target="_blank" rel="noreferrer"><FileDown />Download PDF</a>}
      />

      <form className="card mb-6 flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="label" htmlFor="month">Month</label>
          <input className="input" type="month" id="month" name="month" defaultValue={month} />
        </div>
        <div className="min-w-48">
          <label className="label" htmlFor="route">Route</label>
          <select className="input" id="route" name="route" defaultValue={route}>
            <option value="">All routes</option>
            {routes.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select>
        </div>
        <button className="btn">Show report</button>
      </form>

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Movements" value={r.movements} icon={CalendarCheck} />
        <StatCard label="Vehicle trips" value={r.totals.vehiclesMoved} icon={Bus} tone="slate" />
        <StatCard label="Passengers carried" value={r.totals.passengers} icon={Users} tone="green" />
        <StatCard label="Absences" value={r.totals.absent} icon={UserX} tone="red" />
        <StatCard label="Attendance" value={r.attendancePct === null ? "—" : `${r.attendancePct}%`} icon={Percent} tone="amber" />
      </div>

      <div className="mb-6 grid gap-6 2xl:grid-cols-3">
        <div className="card-flush 2xl:col-span-2">
          <div className="card-header"><h2 className="h2">Completed movements</h2></div>
          {r.rows.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No completed movements">Nothing was finished in this month yet.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Date</th><th>Route</th><th className="num">Planned</th><th className="num">Boarded</th><th className="num">Pass.</th>
                    <th className="num">Absent</th><th className="num">Not in</th><th className="num">Vehicles</th><th className="num">Parked</th>
                  </tr>
                </thead>
                <tbody>
                  {r.rows.map((x) => (
                    <tr key={x.id}>
                      <td className="whitespace-nowrap"><Link className="link font-medium" href={`/movements/${x.id}`}>{prettyDate(x.date)}</Link><div className="text-xs text-slate-500">{x.time}</div></td>
                      <td className="whitespace-nowrap">{x.route}</td>
                      <td className="num">{x.planned}</td><td className="num text-emerald-700">{x.boarded}</td><td className="num">{x.passengers}</td>
                      <td className="num text-red-700">{x.absent}</td><td className="num text-amber-700">{x.notCheckedIn}</td><td className="num">{x.vehiclesMoved}</td><td className="num">{x.parked}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={2}>Total</td>
                    <td className="num">{r.totals.planned}</td><td className="num">{r.totals.boarded}</td><td className="num">{r.totals.passengers}</td>
                    <td className="num">{r.totals.absent}</td><td className="num">{r.totals.notCheckedIn}</td><td className="num">{r.totals.vehiclesMoved}</td><td className="num">{r.totals.parked}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        <div className="card-flush">
          <div className="card-header"><h2 className="h2">Most absences</h2></div>
          {r.topAbsentees.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">No absences this month.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {r.topAbsentees.map((a) => (
                <li key={a.personId}>
                  <Link href={`/people/${a.personId}`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50">
                    <Avatar name={a.fullName} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{a.fullName}</span>
                      <span className="text-xs text-slate-500">{a.personId}</span>
                    </span>
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-200">{a.times}×</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card">
          <div className="mb-1 flex items-center gap-2"><FileSpreadsheet className="size-5 text-brand-600" /><h2 className="h2">Export data</h2></div>
          <p className="mb-4 text-sm text-slate-500">All movements in the date range, any status: one sheet of movements and one row per person per movement.</p>
          <form action="/api/export" method="get" className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="from">From</label><input className="input" type="date" id="from" name="from" defaultValue={b.from} required /></div>
              <div><label className="label" htmlFor="to">To</label><input className="input" type="date" id="to" name="to" defaultValue={b.to} required /></div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" name="format" value="xlsx"><Download />Excel (.xlsx)</button>
              <button className="btn" name="format" value="csv">Movements CSV</button>
              <button className="btn" name="format" value="csv-attendance">Attendance CSV</button>
            </div>
          </form>
        </div>
        <Backups />
      </div>
    </>
  );
}

async function Backups() {
  const store = await blobStore();
  const stored = store ? (await store.list().catch(() => ({ blobs: [] }))).blobs.map((b) => b.key).sort().reverse() : null;
  return (
    <div className="card">
      <div className="mb-1 flex items-center gap-2"><Database className="size-5 text-brand-600" /><h2 className="h2">Backups</h2></div>
      <p className="mb-4 text-sm text-slate-500">
        A full copy of all data (without passwords) is saved automatically on the 1st of each month. The database host also keeps point-in-time restore.
      </p>
      <a className="btn" href="/api/backup"><Download />Download a backup now</a>
      {stored === null ? (
        <p className="mt-4 text-sm text-slate-500">Saved monthly backups appear here once the app runs on Netlify.</p>
      ) : stored.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No monthly backups saved yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
          {stored.slice(0, 12).map((k) => (
            <li key={k}><a className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50" href={`/api/backup?stored=${encodeURIComponent(k)}`}><Archive className="size-4 text-slate-400" /><span className="font-mono text-xs">{k}</span></a></li>
          ))}
        </ul>
      )}
    </div>
  );
}
