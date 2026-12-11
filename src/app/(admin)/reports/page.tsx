import Link from "next/link";
import { monthlyReport } from "@/lib/report";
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
    <div className="space-y-6">
      <h1 className="h1">Reports</h1>

      <div className="card space-y-3">
        <h2 className="h2">Monthly report</h2>
        <form className="flex flex-wrap items-end gap-2">
          <div>
            <label className="label" htmlFor="month">Month</label>
            <input className="input" type="month" id="month" name="month" defaultValue={month} />
          </div>
          <div>
            <label className="label" htmlFor="route">Route</label>
            <select className="input" id="route" name="route" defaultValue={route}>
              <option value="">All routes</option>
              {routes.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
          </div>
          <button className="btn">Show</button>
          <a className="btn btn-primary" href={`/api/reports/monthly?${qs}`} target="_blank" rel="noreferrer">Download PDF</a>
        </form>
        <p className="muted">Only movements where onboarding was finished are counted.</p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            [r.movements, "Movements"],
            [r.totals.vehiclesMoved, "Vehicle trips"],
            [r.totals.passengers, "Passengers carried"],
            [r.totals.absent, "Absences"],
            [r.attendancePct === null ? "—" : `${r.attendancePct}%`, "Attendance"],
          ].map(([n, l]) => (
            <div key={String(l)} className="rounded-md border border-slate-200 p-3">
              <div className="text-2xl font-semibold tabular-nums">{n}</div>
              <div className="muted">{l}</div>
            </div>
          ))}
        </div>

        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Date</th><th>Time</th><th>Route</th><th className="num">Planned</th><th className="num">Boarded</th><th className="num">Passengers</th>
                <th className="num">Absent</th><th className="num">Not checked in</th><th className="num">Vehicles moved</th><th className="num">Parked</th>
              </tr>
            </thead>
            <tbody>
              {r.rows.length === 0 && <tr><td colSpan={10} className="muted">No completed movements in this month.</td></tr>}
              {r.rows.map((x) => (
                <tr key={x.id}>
                  <td><Link className="text-brand-700 hover:underline" href={`/movements/${x.id}`}>{prettyDate(x.date)}</Link></td>
                  <td>{x.time}</td><td>{x.route}</td>
                  <td className="num">{x.planned}</td><td className="num">{x.boarded}</td><td className="num">{x.passengers}</td>
                  <td className="num">{x.absent}</td><td className="num">{x.notCheckedIn}</td><td className="num">{x.vehiclesMoved}</td><td className="num">{x.parked}</td>
                </tr>
              ))}
              {r.rows.length > 0 && (
                <tr className="font-semibold">
                  <td colSpan={3}>Total</td>
                  <td className="num">{r.totals.planned}</td><td className="num">{r.totals.boarded}</td><td className="num">{r.totals.passengers}</td>
                  <td className="num">{r.totals.absent}</td><td className="num">{r.totals.notCheckedIn}</td><td className="num">{r.totals.vehiclesMoved}</td><td className="num">{r.totals.parked}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {r.topAbsentees.length > 0 && (
          <div>
            <h3 className="mb-1 text-sm font-semibold">Most frequent absences (absent or not checked in)</h3>
            <ul className="text-sm">
              {r.topAbsentees.map((a) => (
                <li key={a.personId}>
                  <Link className="text-brand-700 hover:underline" href={`/people/${a.personId}`}>{a.fullName}</Link>{" "}
                  <span className="muted">({a.personId})</span>: {a.times}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="card space-y-3">
        <h2 className="h2">Export data</h2>
        <p className="muted">All movements in the date range, any status: one sheet of movements and one row per person per movement.</p>
        <form action="/api/export" method="get" className="flex flex-wrap items-end gap-2">
          <div>
            <label className="label" htmlFor="from">From</label>
            <input className="input" type="date" id="from" name="from" defaultValue={b.from} required />
          </div>
          <div>
            <label className="label" htmlFor="to">To</label>
            <input className="input" type="date" id="to" name="to" defaultValue={b.to} required />
          </div>
          <button className="btn btn-primary" name="format" value="xlsx">Excel (.xlsx)</button>
          <button className="btn" name="format" value="csv">Movements CSV</button>
          <button className="btn" name="format" value="csv-attendance">Attendance CSV</button>
        </form>
      </div>

      <Backups />
    </div>
  );
}

async function Backups() {
  const store = await blobStore();
  const stored = store ? (await store.list().catch(() => ({ blobs: [] }))).blobs.map((b) => b.key).sort().reverse() : null;
  return (
    <div className="card space-y-3">
      <h2 className="h2">Backups</h2>
      <p className="muted">
        A full copy of all data (gzipped JSON, without passwords) is saved automatically on the 1st of each month.
        The database host also keeps point-in-time restore. You can download a copy at any time.
      </p>
      <a className="btn" href="/api/backup">Download a backup now</a>
      {stored === null ? (
        <p className="muted">Saved monthly backups appear here once the app runs on Netlify.</p>
      ) : stored.length === 0 ? (
        <p className="muted">No monthly backups saved yet.</p>
      ) : (
        <ul className="text-sm">
          {stored.slice(0, 24).map((k) => (
            <li key={k}><a className="text-brand-700 hover:underline" href={`/api/backup?stored=${encodeURIComponent(k)}`}>{k}</a></li>
          ))}
        </ul>
      )}
    </div>
  );
}
