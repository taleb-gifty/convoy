import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { prettyDate, prettyDateTime } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";

export default async function PersonPage({ params }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const p = await db.person.findUnique({
    where: { id: decodeURIComponent(id) },
    include: {
      vehicles: { where: { active: true } },
      assignments: {
        include: { movement: { include: { fromCity: true, toCity: true } }, movementVehicle: true },
        orderBy: [{ movement: { date: "desc" } }, { movement: { time: "desc" } }],
      },
    },
  });
  if (!p) notFound();

  const done = p.assignments.filter((a) => a.movement.status === "COMPLETED");
  const boarded = done.filter((a) => a.status === "BOARDED").length;
  const absent = done.filter((a) => a.status === "ABSENT").length;
  const notChecked = done.filter((a) => a.status === "NOT_CHECKED_IN").length;

  return (
    <div className="space-y-4">
      <div>
        <div className="muted"><Link href="/people" className="hover:underline">People</Link> /</div>
        <h1 className="h1">{p.fullName} <span className="font-mono text-base text-slate-500">{p.id}</span></h1>
        <p className="muted">
          {p.age ? `Age ${p.age} · ` : ""}
          {p.vehicles.length ? `Driver of ${p.vehicles.map((v) => `${v.id} (${v.plate})`).join(", ")}` : "Passenger"}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          [done.length, "Completed movements"],
          [boarded, "Boarded"],
          [absent, "Absent"],
          [notChecked, "Not checked in"],
          [done.length ? `${Math.round((boarded / done.length) * 100)}%` : "—", "Attendance"],
        ].map(([n, l]) => (
          <div key={String(l)} className="card">
            <div className="text-2xl font-semibold tabular-nums">{n}</div>
            <div className="muted">{l}</div>
          </div>
        ))}
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>Date</th><th>Time</th><th>Route</th><th>Role</th><th>Vehicle</th><th>Status</th><th>Checked</th></tr></thead>
          <tbody>
            {p.assignments.length === 0 && <tr><td colSpan={7} className="muted">No movements yet.</td></tr>}
            {p.assignments.map((a) => (
              <tr key={a.id}>
                <td><Link className="text-brand-700 hover:underline" href={`/movements/${a.movementId}`}>{prettyDate(a.movement.date)}</Link></td>
                <td>{a.movement.time}</td>
                <td>{a.movement.fromCity.name} → {a.movement.toCity.name}</td>
                <td>{a.role === "DRIVER" ? "Driver" : "Passenger"}</td>
                <td>{a.movementVehicle?.vehicleId ?? "—"}</td>
                <td>{a.movement.status === "COMPLETED" || a.status !== "PLANNED" ? <StatusBadge status={a.status} /> : <span className="muted">Upcoming</span>}</td>
                <td>{prettyDateTime(a.checkedAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
