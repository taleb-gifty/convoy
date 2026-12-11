"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DndContext, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { Bus, ChevronDown, CircleParking, Lock, Plus, Search, Shuffle, UserPlus, Wand2, X } from "lucide-react";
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
import { confirmDialog, toast } from "@/components/feedback";
import { Spinner } from "@/components/forms";
import { Alert, Avatar, Progress } from "@/components/ui";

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
  const seatedCount = counting.length - unseated.length;

  function act(fn: () => Promise<ActionResult>, okText?: string) {
    start(async () => {
      const r = await fn();
      if (!r.ok) {
        toast(r.message, "error");
        setAssignments(initial);
      } else if (okText || r.message) toast(r.message || okText!);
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
      if (v.state === "PARKED") return toast(`${v.vehicleId} is parked.`, "error");
      if (load >= seats(v)) return toast(`${v.vehicleId} is full.`, "error");
    }
    setAssignments((prev) => prev.map((x) => (x.id === assignmentId ? { ...x, movementVehicleId: mvId } : x)));
    act(() => moveAction(movementId, assignmentId, mvId));
  }

  async function remove(a: BoardAssignment) {
    if (await confirmDialog({ title: `Remove ${a.fullName}?`, body: "They are taken off this movement only. You can add them back by ID.", confirmLabel: "Remove", danger: true })) {
      act(() => removePassengerAction(movementId, a.id), `${a.fullName} removed.`);
    }
  }

  function onDragEnd(e: DragEndEvent) {
    if (e.over) move(String(e.active.id), String(e.over.id));
  }

  const q = query.trim().toLowerCase();
  const highlight = (a: BoardAssignment) => q !== "" && (a.fullName.toLowerCase().includes(q) || a.personId.toLowerCase().includes(q));
  const matches = q ? passengers.filter(highlight).length : 0;

  return (
    <div className="space-y-5">
      {/* Summary and tools */}
      <div className="card-flush">
        <div className="grid grid-cols-2 divide-slate-100 border-b border-slate-100 sm:grid-cols-4 sm:divide-x">
          <Figure label="Passengers" value={counting.length} />
          <Figure label="Seats in moving vehicles" value={totalSeats} tone={shortfall ? "text-red-600" : undefined} />
          <Figure label="Vehicles moving" value={`${moving.length}/${vehicles.length}`} />
          <Figure label="Without a seat" value={unseated.length} tone={unseated.length ? "text-red-600" : "text-emerald-600"} />
        </div>
        <div className="no-print flex flex-wrap items-center gap-2 p-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" placeholder="Find a person…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Find a person" />
            {q && <span className="absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-500">{matches} found</span>}
          </div>
          {editable && (
            <>
              <button className="btn" disabled={pending || unseated.length === 0} onClick={() => act(() => autoAssignAction(movementId, "unseated"))}>
                <Wand2 />Seat unseated
              </button>
              <button
                className="btn"
                disabled={pending}
                onClick={async () => {
                  if (await confirmDialog({ title: "Reseat everyone?", body: "All passengers are shuffled and spread evenly again. Manual changes are lost.", confirmLabel: "Reseat everyone" })) {
                    act(() => autoAssignAction(movementId, "all"));
                  }
                }}
              >
                <Shuffle />Reassign all
              </button>
              <AddPassenger disabled={pending} onAdd={(pid) => act(() => addPassengerAction(movementId, pid), `Added ${pid}.`)} />
            </>
          )}
          <div className="ml-auto flex items-center gap-2">
            {pending && <span className="flex items-center gap-1.5 text-sm text-slate-500"><Spinner />Saving</span>}
            {editable && (
              <button
                className="btn btn-primary"
                disabled={pending || shortfall > 0 || unseated.length > 0}
                title={shortfall || unseated.length ? "Everyone needs a seat first" : undefined}
                onClick={async () => {
                  if (await confirmDialog({ title: "Finalize this movement?", body: "Seating is locked and the movement appears in the boarding officer's check-in list. You can reopen it later if needed.", confirmLabel: "Finalize" })) {
                    act(() => finalizeAction(movementId), "Movement finalized. It's ready for check-in.");
                  }
                }}
              >
                <Lock />Finalize
              </button>
            )}
            {status === "FINALIZED" && (
              <button className="btn" disabled={pending} onClick={() => act(() => reopenAction(movementId), "Reopened as draft.")}>
                Reopen as draft
              </button>
            )}
          </div>
        </div>
        {editable && counting.length > 0 && (
          <div className="flex items-center gap-3 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
            <span className="whitespace-nowrap">{seatedCount} of {counting.length} seated</span>
            <Progress value={seatedCount} max={counting.length} />
          </div>
        )}
      </div>

      {shortfall > 0 && (
        <Alert tone="error" title={`Short of ${shortfall} seat${shortfall > 1 ? "s" : ""}`}>
          {counting.length} passengers for {totalSeats} seats. Unpark a vehicle, add one to the fleet, or remove passengers. The movement can&apos;t be finalized until everyone has a seat.
        </Alert>
      )}

      <DndContext id={`seating-${movementId}`} sensors={sensors} onDragEnd={onDragEnd}>
        {(unseated.length > 0 || editable) && (
          <Drop
            id={UNSEATED}
            disabled={!editable}
            className={`rounded-xl border-2 border-dashed p-4 transition-colors ${unseated.length ? "border-red-200 bg-red-50/50" : "border-slate-200 bg-surface/50"}`}
          >
            <div className="mb-2.5 flex items-center gap-2">
              <h3 className="text-sm font-semibold text-ink">Without a seat</h3>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${unseated.length ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-500"}`}>{unseated.length}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {unseated.length === 0 && <span className="text-sm text-slate-500">Everyone has a seat. Drag a passenger here to take them out of a vehicle.</span>}
              {unseated.map((a) => (
                <Chip key={a.id} a={a} editable={editable} hl={highlight(a)} vehicles={moving} onMove={move} onRemove={() => remove(a)} />
              ))}
            </div>
          </Drop>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {vehicles.map((v) => {
            const list = byVehicle.get(v.id) ?? [];
            const load = list.filter((a) => a.status !== "ABSENT").length;
            const driver = assignments.find((a) => a.personId === v.driverId);
            const parked = v.state === "PARKED";
            const full = load >= seats(v);
            return (
              <Drop
                key={v.id}
                id={v.id}
                disabled={!editable || parked}
                className={`flex flex-col rounded-xl border bg-surface shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-shadow ${parked ? "border-dashed border-slate-300 bg-slate-50/80" : "border-slate-200/80"}`}
              >
                <div className="flex items-start justify-between gap-3 p-4 pb-3">
                  <div className="flex items-center gap-3">
                    <div className={`flex size-9 items-center justify-center rounded-lg ${parked ? "bg-slate-200 text-slate-500" : "bg-brand-50 text-brand-600"}`}>
                      {parked ? <CircleParking className="size-[18px]" /> : <Bus className="size-[18px]" />}
                    </div>
                    <div>
                      <div className="font-bold text-ink">{v.vehicleId} <span className="font-medium text-slate-500">· {v.make}</span></div>
                      <div className="font-mono text-[11px] tracking-wide text-slate-500">{v.plate}</div>
                    </div>
                  </div>
                  {parked ? (
                    <span className="badge bg-slate-100 text-slate-600 ring-slate-200">Parked</span>
                  ) : (
                    <span className={`text-sm font-bold tabular-nums ${load > seats(v) ? "text-red-600" : full ? "text-emerald-600" : "text-slate-600"}`}>
                      {load}<span className="font-normal text-slate-400">/{seats(v)}</span>
                    </span>
                  )}
                </div>
                {!parked && <div className="px-4"><Progress value={load} max={seats(v)} /></div>}

                <div className="flex items-center gap-2 px-4 pt-3 text-sm">
                  <span className="eyebrow">Driver</span>
                  {v.driverName ? (
                    <span className="flex min-w-0 items-center gap-1.5 font-medium text-ink"><Avatar name={v.driverName} size="sm" /><span className="truncate">{v.driverName}</span></span>
                  ) : (
                    <span className="text-slate-400">None</span>
                  )}
                  {driver && status !== "DRAFT" && driver.role === "DRIVER" && <StatusBadge status={driver.status} />}
                </div>
                {parked && driver?.role === "PASSENGER" && <p className="px-4 pt-1 text-xs text-slate-500">Riding as a passenger in another vehicle.</p>}

                <div className="flex min-h-12 flex-1 flex-wrap content-start gap-1.5 p-4">
                  {list.map((a) => (
                    <Chip key={a.id} a={a} editable={editable} hl={highlight(a)} vehicles={moving} onMove={move} showStatus={status !== "DRAFT"} onRemove={() => remove(a)} />
                  ))}
                  {list.length === 0 && !parked && <span className="text-xs text-slate-400">{editable ? "Drag passengers here" : "No passengers"}</span>}
                </div>

                {editable && (
                  <div className="border-t border-slate-100 p-2">
                    <button className="btn btn-ghost btn-sm w-full text-slate-600" disabled={pending} onClick={() => act(() => parkAction(movementId, v.id, !parked), parked ? `${v.vehicleId} is back in the movement.` : `${v.vehicleId} parked. Its passengers need new seats.`)}>
                      {parked ? <><Plus />Use this vehicle</> : <><CircleParking />Park this vehicle</>}
                    </button>
                  </div>
                )}
              </Drop>
            );
          })}
        </div>
      </DndContext>
    </div>
  );
}

function Figure({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="px-4 py-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-xl font-bold tabular-nums ${tone ?? "text-ink"}`}>{value}</div>
    </div>
  );
}

function Drop({ id, disabled, className, children }: { id: string; disabled: boolean; className: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div ref={setNodeRef} className={`${className} ${isOver ? "ring-2 ring-brand-500 ring-offset-2" : ""}`}>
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
      className={`group inline-flex max-w-full items-center gap-1.5 rounded-full border py-0.5 pr-1 pl-0.5 text-xs transition-shadow ${
        hl ? "border-amber-300 bg-amber-50 ring-2 ring-amber-200" : "border-slate-200 bg-surface hover:border-slate-300"
      } ${isDragging ? "shadow-xl ring-2 ring-brand-300" : ""} ${a.status === "ABSENT" ? "opacity-50" : ""}`}
    >
      <span {...listeners} {...attributes} className={`flex min-w-0 items-center gap-1.5 ${editable ? "cursor-grab touch-none active:cursor-grabbing" : ""}`} title={`${a.fullName} · ${a.personId}`}>
        <Avatar name={a.fullName} size="sm" />
        <span className={`truncate font-medium text-slate-700 ${a.status === "ABSENT" ? "line-through" : ""}`}>{a.fullName}</span>
      </span>
      {showStatus && a.status !== "PLANNED" && <StatusBadge status={a.status} />}
      {editable && (
        <span className="flex items-center">
          <span className="relative flex size-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <ChevronDown className="size-3.5" />
            <select
              aria-label={`Move ${a.fullName}`}
              className="absolute inset-0 cursor-pointer opacity-0"
              value=""
              onChange={(e) => e.target.value && onMove(a.id, e.target.value)}
            >
              <option value="">Move {a.fullName} to…</option>
              {a.movementVehicleId && <option value={UNSEATED}>Without a seat</option>}
              {vehicles.filter((v) => v.id !== a.movementVehicleId).map((v) => (
                <option key={v.id} value={v.id}>{v.vehicleId} · {v.make}</option>
              ))}
            </select>
          </span>
          <button type="button" aria-label={`Remove ${a.fullName}`} className="flex size-5 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={onRemove}>
            <X className="size-3.5" />
          </button>
        </span>
      )}
    </div>
  );
}

function AddPassenger({ onAdd, disabled }: { onAdd: (personId: string) => void; disabled: boolean }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex gap-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) onAdd(v.trim());
        setV("");
      }}
    >
      <div className="relative">
        <UserPlus className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
        <input className="input w-44 pl-9" placeholder="Add by ID, e.g. P012" value={v} onChange={(e) => setV(e.target.value)} aria-label="Add a passenger by ID" />
      </div>
      <button className="btn" disabled={disabled || !v.trim()}>Add</button>
    </form>
  );
}

