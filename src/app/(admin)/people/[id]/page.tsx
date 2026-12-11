import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarCheck, HelpCircle, History, Percent, UserCheck, UserX } from "lucide-react";
import { db } from "@/lib/db";
import { prettyDate, prettyDateTime } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { Avatar, EmptyState, PageHeader, Route, StatCard } from "@/components/ui";

export async function generateMetadata({ params }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const p = await db.person.findUnique({ where: { id: decodeURIComponent(id) }, select: { fullName: true } });
  return { title: p?.fullName ?? "Person" };
}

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
    <>
      <PageHeader
        crumbs={[{ href: "/people", label: "People" }]}
        title={<><Avatar name={p.fullName} size="lg" />{p.fullName}</>}
        meta={
          <>
            <span className="font-mono">{p.id}</span>
            {p.age ? <span>Age {p.age}</span> : null}
            <span>{p.vehicles.length ? `Driver of ${p.vehicles.map((v) => `${v.id} (${v.plate})`).join(", ")}` : "Passenger"}</span>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Completed movements" value={done.length} icon={CalendarCheck} />
        <StatCard label="Boarded" value={boarded} icon={UserCheck} tone="green" />
        <StatCard label="Absent" value={absent} icon={UserX} tone="red" />
        <StatCard label="Not checked in" value={notChecked} icon={HelpCircle} tone="amber" />
        <StatCard label="Attendance" value={done.length ? `${Math.round((boarded / done.length) * 100)}%` : "—"} icon={Percent} tone="slate" />
      </div>

      <div className="card-flush">
        <div className="card-header"><h2 className="h2">Movement history</h2></div>
        {p.assignments.length === 0 ? (
          <EmptyState icon={History} title="No movements yet">They will appear here once this person is on a movement.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Route</th><th>Role</th><th>Vehicle</th><th>Status</th><th>Checked</th></tr></thead>
              <tbody>
                {p.assignments.map((a) => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap"><Link className="link font-medium" href={`/movements/${a.movementId}`}>{prettyDate(a.movement.date)}</Link><div className="text-xs text-slate-500">{a.movement.time}</div></td>
                    <td className="whitespace-nowrap"><Route from={a.movement.fromCity.name} to={a.movement.toCity.name} /></td>
                    <td>{a.role === "DRIVER" ? "Driver" : "Passenger"}</td>
                    <td className="font-mono text-xs">{a.movementVehicle?.vehicleId ?? "—"}</td>
                    <td>{a.movement.status === "COMPLETED" || a.status !== "PLANNED" ? <StatusBadge status={a.status} /> : <span className="text-slate-500">Upcoming</span>}</td>
                    <td className="whitespace-nowrap text-slate-500">{prettyDateTime(a.checkedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
