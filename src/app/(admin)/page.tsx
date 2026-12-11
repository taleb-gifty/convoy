import Link from "next/link";
import { db } from "@/lib/db";
import { dateFromYmd, prettyDate, todayYmd } from "@/lib/format";
import { seatsOf } from "@/lib/seating";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const today = dateFromYmd(todayYmd());
  const [vehicles, upcoming, unfinished, drafts] = await Promise.all([
    db.vehicle.findMany({ where: { active: true } }),
    db.movement.findMany({
      where: { date: { gte: today } },
      include: { fromCity: true, toCity: true, _count: { select: { assignments: { where: { role: "PASSENGER" } } } } },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      take: 15,
    }),
    db.movement.findMany({
      where: { date: { lt: today }, status: { not: "COMPLETED" } },
      include: { fromCity: true, toCity: true },
      orderBy: [{ date: "asc" }, { time: "asc" }],
    }),
    db.movement.count({ where: { status: "DRAFT" } }),
  ]);
  const seats = vehicles.reduce((s, v) => s + seatsOf(v), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Dashboard</h1>
        <div className="flex gap-2">
          <Link href="/files" className="btn btn-primary">Upload passenger file</Link>
          <Link href="/movements/new" className="btn">New movement</Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card">
          <div className="muted">Active vehicles</div>
          <div className="text-2xl font-semibold">{vehicles.length}</div>
        </div>
        <div className="card">
          <div className="muted">Passenger seats (all vehicles moving)</div>
          <div className="text-2xl font-semibold">{seats}</div>
        </div>
        <div className="card">
          <div className="muted">Draft movements</div>
          <div className="text-2xl font-semibold">{drafts}</div>
        </div>
      </div>

      {vehicles.length === 0 && (
        <div className="card border-amber-300 bg-amber-50">
          No vehicles yet. <Link className="underline" href="/vehicles">Upload the vehicle file</Link> before creating movements.
        </div>
      )}

      {unfinished.length > 0 && (
        <div className="card border-amber-300 bg-amber-50">
          <h2 className="h2 mb-2">Past movements with check-in not finished</h2>
          <ul className="space-y-1 text-sm">
            {unfinished.map((m) => (
              <li key={m.id}>
                <Link className="underline" href={`/movements/${m.id}`}>
                  {prettyDate(m.date)} {m.time} · {m.fromCity.name} → {m.toCity.name}
                </Link>{" "}
                <StatusBadge status={m.status} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card">
        <h2 className="h2 mb-3">Upcoming movements</h2>
        {upcoming.length === 0 ? (
          <p className="muted">Nothing scheduled.</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr><th>Date</th><th>Time</th><th>Route</th><th className="num">Passengers</th><th>Status</th></tr>
            </thead>
            <tbody>
              {upcoming.map((m) => (
                <tr key={m.id}>
                  <td><Link className="text-brand-700 hover:underline" href={`/movements/${m.id}`}>{prettyDate(m.date)}</Link></td>
                  <td>{m.time}</td>
                  <td>{m.fromCity.name} → {m.toCity.name}</td>
                  <td className="num">{m._count.assignments}</td>
                  <td><StatusBadge status={m.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
