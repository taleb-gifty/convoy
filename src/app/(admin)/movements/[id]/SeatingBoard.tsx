"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import {
  addPassengerAction,
  autoAssignAction,
  finalizeAction,
  moveAction,
  parkAction,
  removePassengerAction,
  reopenAction,
  type ActionResult,
} from "@/server/movements";
import { StatusBadge } from "@/components/StatusBadge";

export type BoardVehicle = {
  id: string;
  vehicleId: string;
  make: string;
  plate: string;
  capacityInclDriver: number;
  driverId: string | null;
  driverName: string | null;
  state: "MOVING" | "PARKED";
};
export type BoardAssignment = {
  id: string;
  personId: string;
  fullName: string;
  role: "DRIVER" | "PASSENGER";
  movementVehicleId: string | null;
  status: string;
};

const UNSEATED = "__unseated";
const seats = (v: BoardVehicle) => Math.max(0, v.capacityInclDriver - 1);

export function SeatingBoard({
  movementId,
  status,
  vehicles,
  assignments: initial,
}: {
  movementId: string;
  status: string;
  vehicles: BoardVehicle[];
  assignments: BoardAssignment[];
}) {
  const router = useRouter();
  const editable = status === "DRAFT";
  const [assignments, setAssignments] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [query, setQuery] = useState("");
  // Reset local (optimistic) state when the server sends fresh data.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setAssignments(initial);
  }

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }));

  const passengers = assignments.filter((a) => a.role === "PASSENGER");
  const counting = passengers.filter((a) => a.status !== "ABSENT");
  const byVehicle = useMemo(() => {
    const m = new Map<string, BoardAssignment[]>();
    for (const a of passengers) {
      const k = a.movementVehicleId ?? UNSEATED;
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return m;
  }, [passengers]);
  const moving = vehicles.filter((v) => v.state === "MOVING");
  const totalSeats = moving.reduce((s, v) => s + seats(v), 0);
  const shortfall = Math.max(0, counting.length - totalSeats);
  const unseated = (byVehicle.get(UNSEATED) ?? []).filter((a) => a.status !== "ABSENT");

  function act(fn: () => Promise<ActionResult>, okText?: string) {
    setMsg(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        setMsg({ ok: false, text: r.message });
        setAssignments(initial);
      } else if (okText || r.message) setMsg({ ok: true, text: r.message || okText! });
      router.refresh();
    });
  }

  function move(assignmentId: string, target: string) {
    const mvId = target === UNSEATED ? null : target;
    const a = assignments.find((x) => x.id === assignmentId);
    if (!a || a.movementVehicleId === mvId) return;
    if (mvId) {
      const v = vehicles.find((x) => x.id === mvId)!;
      const load = (byVehicle.get(mvId) ?? []).filter((x) => x.status !== "ABSENT").length;
      if (v.state === "PARKED") return setMsg({ ok: false, text: `${v.vehicleId} is parked.` });
      if (load >= seats(v)) return setMsg({ ok: false, text: `${v.vehicleId} is full.` });
    }
    setAssignments((prev) => prev.map((x) => (x.id === assignmentId ? { ...x, movementVehicleId: mvId } : x)));
    act(() => moveAction(movementId, assignmentId, mvId));
  }

  function onDragEnd(e: DragEndEvent) {
    if (e.over) move(String(e.active.id), String(e.over.id));
  }

  const q = query.trim().toLowerCase();
  const highlight = (a: BoardAssignment) => q !== "" && (a.fullName.toLowerCase().includes(q) || a.personId.toLowerCase().includes(q));

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-2">
        <div><span className="muted">Passengers </span><strong>{counting.length}</strong></div>
        <div><span className="muted">Seats in moving vehicles </span><strong>{totalSeats}</strong></div>
        <div><span className="muted">Vehicles moving </span><strong>{moving.length}/{vehicles.length}</strong></div>
        <div><span className="muted">Without a seat </span><strong className={unseated.length ? "text-red-700" : ""}>{unseated.length}</strong></div>
        <input className="input ml-auto w-48" placeholder="Find a person…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {shortfall > 0 && (
        <div className="rounded-md border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <strong>Short of {shortfall} seat{shortfall > 1 ? "s" : ""}.</strong> {counting.length} passengers for {totalSeats} seats.
          Unpark a vehicle, add one to the fleet, or remove passengers. The movement can&apos;t be finalized until this is fixed.
        </div>
      )}

      <div className="no-print flex flex-wrap items-center gap-2">
        {editable && (
          <>
            <button className="btn" disabled={pending} onClick={() => act(() => autoAssignAction(movementId, "unseated"), "Seated everyone who fit.")}>Seat unseated</button>
            <button className="btn" disabled={pending} onClick={() => confirm("Reseat every passenger from scratch?") && act(() => autoAssignAction(movementId, "all"), "Reseated everyone.")}>Reassign all</button>
            <AddPassenger disabled={pending} onAdd={(pid) => act(() => addPassengerAction(movementId, pid), `Added ${pid}.`)} />
            <button className="btn btn-primary ml-auto" disabled={pending || shortfall > 0 || unseated.length > 0} onClick={() => act(() => finalizeAction(movementId))}>
              Finalize
            </button>
          </>
        )}
        {status === "FINALIZED" && (
          <button className="btn" disabled={pending} onClick={() => act(() => reopenAction(movementId))}>Reopen as draft</button>
        )}
        {pending && <span className="muted">Saving…</span>}
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-green-700" : "text-red-700"}`} role="status">{msg.text}</p>}

      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        {(unseated.length > 0 || editable) && (
          <Drop id={UNSEATED} disabled={!editable} className="card border-dashed">
            <h3 className="h2 mb-2">Without a seat ({unseated.length})</h3>
            <div className="flex flex-wrap gap-1.5">
              {unseated.length === 0 && <span className="muted">Everyone has a seat. Drag a passenger here to unseat them.</span>}
              {unseated.map((a) => (
                <Chip key={a.id} a={a} editable={editable} hl={highlight(a)} vehicles={moving} onMove={move}
                  onRemove={() => confirm(`Remove ${a.fullName} from this movement?`) && act(() => removePassengerAction(movementId, a.id))} />
              ))}
            </div>
          </Drop>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {vehicles.map((v) => {
            const list = byVehicle.get(v.id) ?? [];
            const load = list.filter((a) => a.status !== "ABSENT").length;
            const driver = assignments.find((a) => a.personId === v.driverId);
            const parked = v.state === "PARKED";
            return (
              <Drop key={v.id} id={v.id} disabled={!editable || parked} className={`card ${parked ? "bg-slate-50 opacity-70" : ""}`}>
                <div className="mb-1 flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">{v.vehicleId} · {v.make}</div>
                    <div className="text-xs text-slate-500">{v.plate}</div>
                  </div>
                  <div className={`text-sm tabular-nums ${load > seats(v) ? "text-red-700" : load === seats(v) ? "text-green-700" : "text-slate-600"}`}>
                    {parked ? "Parked" : `${load}/${seats(v)}`}
                  </div>
                </div>
                <div className="mb-2 text-sm">
                  <span className="muted">Driver: </span>
                  {v.driverName ?? "—"}
                  {driver && status !== "DRAFT" && driver.role === "DRIVER" && <> <StatusBadge status={driver.status} /></>}
                  {parked && driver?.role === "PASSENGER" && <span className="muted"> (riding as passenger)</span>}
                </div>
                <div className="flex min-h-8 flex-wrap gap-1.5">
                  {list.map((a) => (
                    <Chip key={a.id} a={a} editable={editable} hl={highlight(a)} vehicles={moving} onMove={move} showStatus={status !== "DRAFT"}
                      onRemove={() => confirm(`Remove ${a.fullName} from this movement?`) && act(() => removePassengerAction(movementId, a.id))} />
                  ))}
                </div>
                {editable && (
                  <button className="btn btn-sm mt-3" disabled={pending} onClick={() => act(() => parkAction(movementId, v.id, !parked))}>
                    {parked ? "Unpark" : "Park this vehicle"}
                  </button>
                )}
              </Drop>
            );
          })}
        </div>
      </DndContext>
    </div>
  );
}

function Drop({ id, disabled, className, children }: { id: string; disabled: boolean; className: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div ref={setNodeRef} className={`${className} ${isOver ? "ring-2 ring-brand-600" : ""}`}>
      {children}
    </div>
  );
}

function Chip({
  a,
  editable,
  hl,
  vehicles,
  onMove,
  onRemove,
  showStatus,
}: {
  a: BoardAssignment;
  editable: boolean;
  hl: boolean;
  vehicles: BoardVehicle[];
  onMove: (id: string, target: string) => void;
  onRemove: () => void;
  showStatus?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: a.id, disabled: !editable });
  const style = transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 50 } : undefined;
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs ${hl ? "border-amber-400 bg-amber-100" : "border-slate-200 bg-slate-50"} ${isDragging ? "shadow-lg" : ""} ${a.status === "ABSENT" ? "line-through opacity-60" : ""}`}
    >
      <span {...listeners} {...attributes} className={editable ? "cursor-grab touch-none" : ""} title={a.personId}>
        {a.fullName}
      </span>
      {showStatus && a.status !== "PLANNED" && <StatusBadge status={a.status} />}
      {editable && (
        <>
          <select
            aria-label={`Move ${a.fullName}`}
            className="w-4 cursor-pointer appearance-none bg-transparent text-slate-400 hover:text-slate-700"
            value=""
            onChange={(e) => e.target.value && onMove(a.id, e.target.value)}
          >
            <option value="">▾</option>
            <option value={UNSEATED}>Unseat</option>
            {vehicles.filter((v) => v.id !== a.movementVehicleId).map((v) => (
              <option key={v.id} value={v.id}>Move to {v.vehicleId}</option>
            ))}
          </select>
          <button type="button" aria-label={`Remove ${a.fullName}`} className="text-slate-400 hover:text-red-700" onClick={onRemove}>×</button>
        </>
      )}
    </div>
  );
}

function AddPassenger({ onAdd, disabled }: { onAdd: (personId: string) => void; disabled: boolean }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) onAdd(v.trim());
        setV("");
      }}
    >
      <input className="input w-36" placeholder="Add by ID (e.g. P012)" value={v} onChange={(e) => setV(e.target.value)} />
      <button className="btn" disabled={disabled}>Add</button>
    </form>
  );
}
