import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { prettyDate, prettyDateTime, prettyTime } from "@/lib/format";
import { deleteMovementAction, updateMovementDetails } from "@/server/movements";
import { MessageForm, Submit } from "@/components/forms";
import { StatusBadge } from "@/components/StatusBadge";
import { movementRow } from "@/lib/report";
import { SeatingBoard } from "./SeatingBoard";

export default async function MovementPage({ params }: PageProps<"/movements/[id]">) {
  const { id } = await params;
  const m = await db.movement.findUnique({
    where: { id },
    include: {
      fromCity: true,
      toCity: true,
      file: true,
      vehicles: { orderBy: { sortOrder: "asc" } },
      assignments: { orderBy: { fullName: "asc" } },
    },
  });
  if (!m) notFound();
  const cities = await db.city.findMany({ orderBy: { name: "asc" } });
  const row = movementRow({
    id: m.id, date: "", time: m.time, from: "", to: "",
    vehicles: m.vehicles.map((v) => ({ state: v.state, driverId: v.driverId })),
    assignments: m.assignments.map((a) => ({ personId: a.personId, fullName: a.fullName, role: a.role, status: a.status })),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="muted"><Link href="/movements" className="hover:underline">Movements</Link> /</div>
          <h1 className="h1">
            {prettyDate(m.date)} · {m.time} · {m.fromCity.name} → {m.toCity.name} <StatusBadge status={m.status} />
          </h1>
          <p className="muted">
            From <span className="font-mono text-xs">{m.file.filename}</span>
            {m.finalizedAt && <> · finalized {prettyDateTime(m.finalizedAt)}</>}
            {m.onboardedAt && <> · onboarding finished {prettyDateTime(m.onboardedAt)}</>}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {m.status !== "DRAFT" && (
            <>
              <Link className="btn" href={`/manifest/${m.id}`}>Manifests</Link>
              <a className="btn" href={`/api/manifest/${m.id}`}>Manifests PDF</a>
              <Link className="btn" href={`/checkin/${m.id}`}>Open check-in</Link>
            </>
          )}
          {m.status !== "COMPLETED" && (
            <details className="relative">
              <summary className="btn cursor-pointer list-none">Edit details</summary>
              <MessageForm action={updateMovementDetails} className="absolute right-0 z-10 mt-2 grid w-64 gap-2 rounded-md border border-slate-200 bg-white p-3 shadow-md">
                <input type="hidden" name="id" value={m.id} />
                <label className="label">Time<input className="input" type="time" name="time" defaultValue={m.time} /></label>
                <label className="label">From
                  <select className="input" name="fromCityId" defaultValue={m.fromCityId}>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                </label>
                <label className="label">To
                  <select className="input" name="toCityId" defaultValue={m.toCityId}>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                </label>
                <Submit className="btn btn-primary btn-sm">Save</Submit>
              </MessageForm>
            </details>
          )}
          {(m.status === "DRAFT" || m.status === "FINALIZED") && (
            <form action={deleteMovementAction}>
              <input type="hidden" name="id" value={m.id} />
              <Submit className="btn btn-danger">Delete</Submit>
            </form>
          )}
        </div>
      </div>

      {(m.status === "BOARDING" || m.status === "COMPLETED") && (
        <div className="card grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-8">
          <Stat label="Planned" v={row.planned} />
          <Stat label="Boarded" v={row.boarded} />
          <Stat label="Passengers" v={row.passengers} />
          <Stat label="Absent" v={row.absent} />
          <Stat label="Not checked in" v={row.notCheckedIn} />
          <Stat label="Vehicles moved" v={row.vehiclesMoved} />
          <Stat label="Departed" v={prettyTime(m.departedAt)} />
          <Stat label="Arrived" v={prettyTime(m.arrivedAt)} />
        </div>
      )}

      <SeatingBoard
        movementId={m.id}
        status={m.status}
        vehicles={m.vehicles.map((v) => ({
          id: v.id, vehicleId: v.vehicleId, make: v.make, plate: v.plate, capacityInclDriver: v.capacityInclDriver,
          driverId: v.driverId, driverName: v.driverName, state: v.state,
        }))}
        assignments={m.assignments.map((a) => ({
          id: a.id, personId: a.personId, fullName: a.fullName, role: a.role, movementVehicleId: a.movementVehicleId, status: a.status,
        }))}
      />
    </div>
  );
}

function Stat({ label, v }: { label: string; v: React.ReactNode }) {
  return (
    <div>
      <div className="muted text-xs">{label}</div>
      <div className="font-semibold tabular-nums">{v}</div>
    </div>
  );
}
