import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CalendarDays,
  Check,
  ClipboardCheck,
  Clock,
  FileDown,
  FileSpreadsheet,
  Pencil,
  Printer,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Bus,
  Navigation,
  Flag,
  HelpCircle,
} from "lucide-react";
import { db } from "@/lib/db";
import { prettyDate, prettyDateTime, prettyTime } from "@/lib/format";
import { deleteMovementAction, updateMovementDetails } from "@/server/movements";
import { MessageForm, Submit } from "@/components/forms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { StatusBadge } from "@/components/StatusBadge";
import { PageHeader, Route, StatCard } from "@/components/ui";
import { movementRow } from "@/lib/report";
import { SeatingBoard } from "./SeatingBoard";
import { IncidentDialog } from "@/components/IncidentDialog";
import { IncidentList } from "@/components/IncidentList";

export async function generateMetadata({ params }: PageProps<"/movements/[id]">) {
  const { id } = await params;
  const m = await db.movement.findUnique({ where: { id }, include: { fromCity: true, toCity: true } });
  return { title: m ? `${m.fromCity.name} to ${m.toCity.name}, ${prettyDate(m.date)}` : "Movement" };
}

const STEPS = [
  { key: "DRAFT", label: "Draft", hint: "Seating" },
  { key: "FINALIZED", label: "Finalized", hint: "Ready for check-in" },
  { key: "BOARDING", label: "Boarding", hint: "Check-in started" },
  { key: "COMPLETED", label: "Completed", hint: "Counted in reports" },
] as const;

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
      incidents: { orderBy: { occurredAt: "desc" } },
    },
  });
  if (!m) notFound();
  const cities = await db.city.findMany({ orderBy: { name: "asc" } });
  const row = movementRow({
    id: m.id, date: "", time: m.time, from: "", to: "",
    vehicles: m.vehicles.map((v) => ({ state: v.state, driverId: v.driverId })),
    assignments: m.assignments.map((a) => ({ personId: a.personId, fullName: a.fullName, role: a.role, status: a.status })),
  });
  const stepIndex = STEPS.findIndex((s) => s.key === m.status);
  const stepTimes: Record<string, Date | null> = { FINALIZED: m.finalizedAt, COMPLETED: m.onboardedAt };

  return (
    <>
      <PageHeader
        crumbs={[{ href: "/movements", label: "Movements" }]}
        title={<><Route from={m.fromCity.name} to={m.toCity.name} /><StatusBadge status={m.status} /></>}
        meta={
          <>
            <span className="flex items-center gap-1.5"><CalendarDays className="size-4 text-slate-400" />{prettyDate(m.date)}</span>
            <span className="flex items-center gap-1.5"><Clock className="size-4 text-slate-400" />{m.time}</span>
            <span className="flex items-center gap-1.5"><FileSpreadsheet className="size-4 text-slate-400" /><span className="font-mono text-xs">{m.file.filename}</span></span>
          </>
        }
        actions={
          <>
            {m.status !== "DRAFT" && (
              <>
                <Link className="btn" href={`/manifest/${m.id}`}><Printer />Manifests</Link>
                <a className="btn" href={`/api/manifest/${m.id}`}><FileDown />PDF</a>
                <a className="btn btn-primary" href={`/checkin/${m.id}`}><ClipboardCheck />Open check-in</a>
              </>
            )}
            {m.status !== "COMPLETED" && (
              <details className="group relative">
                <summary className="btn cursor-pointer list-none"><Pencil />Edit</summary>
                <MessageForm action={updateMovementDetails} className="popover absolute right-0 z-30 mt-2 grid w-72 gap-3">
                  <input type="hidden" name="id" value={m.id} />
                  <div className="text-sm font-semibold text-ink">Edit movement</div>
                  <label className="label">Departure time<input className="input" type="time" name="time" defaultValue={m.time} /></label>
                  <label className="label">From
                    <select className="input" name="fromCityId" defaultValue={m.fromCityId}>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  </label>
                  <label className="label">To
                    <select className="input" name="toCityId" defaultValue={m.toCityId}>{cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  </label>
                  <Submit className="btn btn-primary">Save changes</Submit>
                </MessageForm>
              </details>
            )}
            {(m.status === "DRAFT" || m.status === "FINALIZED") && (
              <form action={deleteMovementAction}>
                <input type="hidden" name="id" value={m.id} />
                <ConfirmButton
                  className="btn btn-danger btn-icon"
                  ariaLabel="Delete movement"
                  title="Delete this movement?"
                  body={`${m.fromCity.name} to ${m.toCity.name} on ${prettyDate(m.date)} and its seating will be deleted. The passenger file stays.`}
                  confirmLabel="Delete movement"
                >
                  <Trash2 />
                </ConfirmButton>
              </form>
            )}
          </>
        }
      />

      <ol className="card mb-6 grid grid-cols-2 gap-x-4 gap-y-4 p-4 sm:grid-cols-4">
        {STEPS.map((s, i) => {
          const done = i < stepIndex || m.status === "COMPLETED";
          const current = i === stepIndex && m.status !== "COMPLETED";
          const when = stepTimes[s.key];
          return (
            <li key={s.key} className="flex items-center gap-3">
              <span
                className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  done ? "bg-brand-600 text-white" : current ? "bg-brand-50 text-brand-700 ring-2 ring-brand-500" : "bg-slate-100 text-slate-400"
                }`}
              >
                {done ? <Check className="size-4" /> : i + 1}
              </span>
              <div className="min-w-0">
                <div className={`text-sm font-semibold ${done || current ? "text-ink" : "text-slate-400"}`}>{s.label}</div>
                <div className="truncate text-xs text-slate-500">{when ? prettyDateTime(when) : s.hint}</div>
              </div>
            </li>
          );
        })}
      </ol>

      {(m.status === "BOARDING" || m.status === "COMPLETED") && (
        <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-8">
          <StatCard label="Planned" value={row.planned} icon={Users} tone="slate" />
          <StatCard label="Boarded" value={row.boarded} icon={UserCheck} tone="green" />
          <StatCard label="Passengers" value={row.passengers} icon={Users} />
          <StatCard label="Absent" value={row.absent} icon={UserX} tone="red" />
          <StatCard label="Not checked in" value={row.notCheckedIn} icon={HelpCircle} tone="amber" />
          <StatCard label="Vehicles moved" value={row.vehiclesMoved} icon={Bus} />
          <StatCard label="Departed" value={<span className="text-2xl">{prettyTime(m.departedAt)}</span>} icon={Navigation} tone="slate" />
          <StatCard label="Arrived" value={<span className="text-2xl">{prettyTime(m.arrivedAt)}</span>} icon={Flag} tone="slate" />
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

      <section className="card-flush mt-6">
        <div className="card-header">
          <h2 className="h2">Incidents{m.incidents.length > 0 && <span className="ml-2 text-sm font-normal text-slate-500">{m.incidents.length}</span>}</h2>
          {m.status !== "DRAFT" && (
            <IncidentDialog
              movementId={m.id}
              className="btn btn-sm"
              vehicles={m.vehicles.map((v) => ({ code: v.vehicleId, label: `${v.vehicleId} · ${v.make} (${v.plate})` }))}
            />
          )}
        </div>
        <IncidentList items={m.incidents} canDelete empty={m.status === "DRAFT" ? "Incidents can be reported once the movement is finalized." : "No incidents reported."} />
      </section>
    </>
  );
}
