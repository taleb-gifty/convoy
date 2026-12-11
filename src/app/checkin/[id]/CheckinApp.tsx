"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bus,
  Check,
  CheckCircle2,
  CircleParking,
  CloudOff,
  Flag,
  Loader2,
  Navigation,
  Search,
  TriangleAlert,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { applyLocal, needSeat, seatedIn, seats, suggestVehicle, type Op, type Snapshot } from "@/lib/checkin";
import { dequeue, enqueue, loadSnapshot, pending, saveSnapshot } from "@/lib/offlineStore";
import { prettyDate, prettyTime } from "@/lib/format";
import { confirmDialog, toast } from "@/components/feedback";
import { Avatar, Progress, Route } from "@/components/ui";
import { IncidentDialog } from "@/components/IncidentDialog";

type DistOp<T> = T extends Op ? Omit<T, "opId" | "at"> : never;
type NewOp = DistOp<Op>;

const clone = (s: Snapshot): Snapshot => JSON.parse(JSON.stringify(s));
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function withPending(server: Snapshot, ops: Op[]) {
  const s = clone(server);
  for (const op of ops) applyLocal(s, op);
  return s;
}

export function CheckinApp({ movementId }: { movementId: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [queued, setQueued] = useState(0);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [reachable, setReachable] = useState(true);
  const [notice, setNotice] = useState<{ tone: "error" | "info"; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const syncingRef = useRef(false);

  const sync = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const ops = await pending(movementId);
      let server: Snapshot | null = null;
      if (ops.length) {
        const r = await fetch(`/api/checkin/${movementId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ops }),
        });
        if (r.status === 401) {
          setNotice({ tone: "error", text: "You've been signed out. Sign in again to sync. Your changes are kept on this device." });
          return;
        }
        if (!r.ok) throw new Error(String(r.status));
        const body = (await r.json()) as { results: { opId: string; ok: boolean; message?: string }[]; snapshot: Snapshot };
        await dequeue(body.results.map((x) => x.opId));
        const rejected = body.results.filter((x) => !x.ok);
        if (rejected.length) setNotice({ tone: "error", text: `Not saved: ${[...new Set(rejected.map((x) => x.message))].join(" ")}` });
        server = body.snapshot;
      } else {
        const r = await fetch(`/api/checkin/${movementId}`, { cache: "no-store" });
        if (r.status === 401) {
          setNotice({ tone: "error", text: "You've been signed out. Sign in again to sync." });
          return;
        }
        if (r.ok) server = (await r.json()) as Snapshot;
        else if (r.status === 404 || r.status === 409) setLoadError(r.status === 404 ? "Movement not found." : "This movement isn't finalized yet.");
      }
      setReachable(true);
      if (server) {
        const left = await pending(movementId);
        const merged = withPending(server, left);
        await saveSnapshot(server);
        setSnap(merged);
        setQueued(left.length);
      }
    } catch {
      // Offline or server unreachable: keep the queue, try again later.
      setReachable(false);
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [movementId]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const local = await loadSnapshot(movementId);
      const ops = await pending(movementId);
      if (alive && local) {
        setSnap(withPending(local, ops));
        setQueued(ops.length);
      }
      setOnline(navigator.onLine);
      await sync();
      if (alive && !local && !navigator.onLine) setLoadError("This movement isn't saved on this device. Open it once while online.");
    })();
    const on = () => {
      setOnline(true);
      sync();
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const t = setInterval(() => sync(), 20_000);
    return () => {
      alive = false;
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      clearInterval(t);
    };
  }, [movementId, sync]);

  async function act(partial: NewOp) {
    if (!snap) return;
    const op = { ...partial, opId: newId(), at: new Date().toISOString() } as Op;
    const next = clone(snap);
    const err = applyLocal(next, op);
    if (err) {
      toast(err, "error");
      return;
    }
    setSnap(next);
    await enqueue(movementId, op);
    setQueued((n) => n + 1);
    sync();
  }

  if (loadError && !snap)
    return (
      <div className="card flex flex-col items-center gap-3 py-10 text-center">
        <CloudOff className="size-8 text-slate-400" />
        <p className="font-medium text-ink">{loadError}</p>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/checkin" className="btn">Back to the list</a>
      </div>
    );
  if (!snap)
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-slate-500">
        <Loader2 className="size-5 animate-spin" />Loading movement…
      </div>
    );

  const m = snap.movement;
  const locked = m.status === "COMPLETED";
  const people = snap.assignments;
  const unmarked = people.filter((a) => a.status === "PLANNED").length;
  const notChecked = people.filter((a) => a.status === "NOT_CHECKED_IN").length;
  const boarded = people.filter((a) => a.status === "BOARDED").length;
  const absent = people.filter((a) => a.status === "ABSENT").length;
  const homeless = needSeat(snap);
  const q = query.trim().toLowerCase();
  const match = (name: string, id: string) => !q || name.toLowerCase().includes(q) || id.toLowerCase().includes(q);

  async function finish() {
    const extra = [
      unmarked ? `${unmarked} not marked will be recorded as "not checked in".` : "",
      homeless.length ? `${homeless.length} still need a seat.` : "",
    ].filter(Boolean).join(" ");
    if (await confirmDialog({ title: "Finish onboarding?", body: `Check-in is locked and the movement is counted in reports. ${extra}`.trim(), confirmLabel: "Finish onboarding" })) {
      act({ op: "finish" });
    }
  }

  return (
    <div className="space-y-4 pb-28">
      <div className="sticky top-14 z-10 -mx-3 border-b border-slate-200 bg-surface/95 px-4 pt-3 pb-3 shadow-sm backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-ink"><Route from={m.from} to={m.to} /></h1>
            <div className="text-sm text-slate-500">{prettyDate(m.date)} · {m.time}</div>
          </div>
          <SyncPill online={online && reachable} queued={queued} syncing={syncing} />
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          <Count label="Boarded" n={boarded} tone="text-emerald-600" />
          <Count label="Absent" n={absent} tone="text-red-600" />
          <Count label={locked ? "Not in" : "To mark"} n={locked ? notChecked : unmarked} tone="text-amber-600" />
          <Count label="Total" n={people.length} tone="text-ink" />
        </div>
        <div className="mt-3"><Progress value={people.length - unmarked} max={people.length} tone={unmarked === 0 ? "green" : "brand"} /></div>
      </div>

      {locked && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div><div className="font-semibold">Onboarding finished</div>Only departure and arrival times can still be recorded.</div>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div className="flex-1">{notice.text}</div>
          <button aria-label="Dismiss" className="text-red-400 hover:text-red-700" onClick={() => setNotice(null)}><X className="size-4" /></button>
        </div>
      )}

      {homeless.length > 0 && !locked && (
        <section className="overflow-hidden rounded-xl border border-amber-300 bg-amber-50">
          <div className="flex items-center gap-2 px-4 pt-4">
            <TriangleAlert className="size-5 text-amber-600" />
            <h2 className="font-semibold text-amber-950">Need a seat ({homeless.length})</h2>
          </div>
          <p className="px-4 pt-1 pb-3 text-sm text-amber-900">Their vehicle is parked. Move each one to a vehicle with free seats.</p>
          <ul className="space-y-2 px-3 pb-3">
            {homeless.map((a) => {
              const sug = suggestVehicle(snap);
              const sugV = snap.vehicles.find((v) => v.id === sug);
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface p-2.5 shadow-xs">
                  <Avatar name={a.fullName} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-ink">{a.fullName}</div>
                    <div className="text-xs text-slate-500">{a.personId}</div>
                  </div>
                  {sugV ? (
                    <button className="btn btn-primary" onClick={() => act({ op: "move", assignmentId: a.id, movementVehicleId: sugV.id })}>
                      Move to {sugV.vehicleId}<ArrowRight />
                    </button>
                  ) : (
                    <span className="text-sm font-medium text-red-700">No free seats</span>
                  )}
                  <MoveSelect snap={snap} current={a.movementVehicleId} onPick={(v) => act({ op: "move", assignmentId: a.id, movementVehicleId: v })} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
        <input className="input h-11 rounded-xl pl-10 text-base sm:text-sm" placeholder="Search name or ID…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search passengers" />
      </div>

      {snap.vehicles.map((v) => {
        const driver = people.find((a) => a.personId === v.driverId);
        // Stable alphabetical order so rows don't jump when someone is marked.
        const riders = people
          .filter((a) => a.movementVehicleId === v.id && a.role === "PASSENGER")
          .sort((x, y) => x.fullName.localeCompare(y.fullName));
        const shown = riders.filter((a) => match(a.fullName, a.personId));
        const driverShown = driver && driver.role === "DRIVER" && match(driver.fullName, driver.personId);
        if (q && !shown.length && !driverShown) return null;
        const parked = v.state === "PARKED";
        const done = riders.filter((a) => a.status !== "PLANNED").length;
        return (
          <section key={v.id} className={`overflow-hidden rounded-xl border bg-surface shadow-xs ${parked ? "border-dashed border-slate-300 bg-slate-50" : "border-slate-200"}`}>
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
              <div className="flex items-center gap-3">
                <div className={`flex size-9 items-center justify-center rounded-lg ${parked ? "bg-slate-200 text-slate-500" : "bg-brand-50 text-brand-600"}`}>
                  {parked ? <CircleParking className="size-[18px]" /> : <Bus className="size-[18px]" />}
                </div>
                <div>
                  <div className="font-bold text-ink">{v.vehicleId} <span className="font-medium text-slate-500">· {v.make}</span></div>
                  <div className="font-mono text-[11px] text-slate-500">{v.plate}</div>
                </div>
              </div>
              <div className="text-right text-xs text-slate-500">
                {parked ? (
                  <span className="badge bg-slate-200 text-slate-600 ring-slate-300">Parked</span>
                ) : (
                  <>
                    <div className="text-sm font-bold text-ink tabular-nums">{seatedIn(snap, v.id).length}/{seats(v)}</div>
                    {riders.length > 0 && <div>{done} of {riders.length} marked</div>}
                  </>
                )}
              </div>
            </div>

            {driver && driver.role === "DRIVER" ? (
              <div className="flex flex-wrap items-center gap-3 bg-slate-50/70 px-4 py-3">
                <Avatar name={driver.fullName} />
                <div className="min-w-0 flex-1">
                  <div className="eyebrow">Driver</div>
                  <div className="truncate font-semibold text-ink">{driver.fullName}</div>
                </div>
                <Toggle
                  disabled={locked}
                  value={driver.status === "BOARDED" ? "yes" : driver.status === "ABSENT" ? "no" : null}
                  yes="Present"
                  no="Absent"
                  onYes={() => act({ op: "driver", movementVehicleId: v.id, present: true })}
                  onNo={async () => {
                    const affected = riders.filter((a) => a.status !== "ABSENT").length;
                    if (
                      affected &&
                      !(await confirmDialog({
                        title: `Mark ${driver.fullName} absent?`,
                        body: `${v.vehicleId} will be parked and its ${affected} passenger${affected > 1 ? "s" : ""} will need another seat.`,
                        confirmLabel: "Mark absent",
                        danger: true,
                      }))
                    )
                      return;
                    act({ op: "driver", movementVehicleId: v.id, present: false });
                  }}
                />
              </div>
            ) : (
              v.driverName && <p className="bg-slate-50/70 px-4 py-3 text-sm text-slate-500">Driver {v.driverName} is riding as a passenger.</p>
            )}

            {!parked && (
              <ul className="divide-y divide-slate-100">
                {shown.map((a) => (
                  <li key={a.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 transition-colors ${a.status === "BOARDED" ? "bg-emerald-50/40" : a.status === "ABSENT" ? "bg-red-50/40" : ""}`}>
                    <Avatar name={a.fullName} />
                    <div className="min-w-0 flex-1">
                      <div className={`truncate font-medium ${a.status === "ABSENT" ? "text-slate-400 line-through" : "text-ink"}`}>{a.fullName}</div>
                      <div className="text-xs text-slate-500">{a.personId}</div>
                    </div>
                    {!locked && <MoveSelect snap={snap} current={a.movementVehicleId} onPick={(to) => act({ op: "move", assignmentId: a.id, movementVehicleId: to })} compact />}
                    <Toggle
                      disabled={locked}
                      value={a.status === "BOARDED" ? "yes" : a.status === "ABSENT" ? "no" : null}
                      yes="Boarded"
                      no="Absent"
                      onYes={() => act({ op: "status", assignmentId: a.id, status: a.status === "BOARDED" ? "PLANNED" : "BOARDED" })}
                      onNo={() => act({ op: "status", assignmentId: a.id, status: a.status === "ABSENT" ? "PLANNED" : "ABSENT" })}
                    />
                  </li>
                ))}
                {shown.length === 0 && <li className="px-4 py-3 text-sm text-slate-500">No passengers.</li>}
              </ul>
            )}
          </section>
        );
      })}

      <div className="flex justify-center pt-2">
        <IncidentDialog
          movementId={m.id}
          className="btn btn-ghost text-amber-700 hover:bg-amber-50"
          vehicles={snap.vehicles.map((v) => ({ code: v.vehicleId, label: `${v.vehicleId} · ${v.make} (${v.plate})` }))}
        />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-surface/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.04)] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <TimeButton icon={Navigation} label="Departed" at={m.departedAt} onSet={(value) => act({ op: "time", field: "departedAt", value })} />
          <TimeButton icon={Flag} label="Arrived" at={m.arrivedAt} onSet={(value) => act({ op: "time", field: "arrivedAt", value })} />
          {!locked && (
            <button className="btn btn-primary btn-lg ml-auto px-4" onClick={finish}>
              <Check />Finish<span className="hidden sm:inline"> onboarding</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Count({ label, n, tone }: { label: string; n: number; tone: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-1 py-1.5 text-center">
      <div className={`text-xl leading-tight font-bold tabular-nums ${tone}`}>{n}</div>
      <div className="text-[11px] text-slate-500">{label}</div>
    </div>
  );
}

function SyncPill({ online, queued, syncing }: { online: boolean; queued: number; syncing: boolean }) {
  if (!online)
    return (
      <span className="badge shrink-0 bg-[#1f2937] text-white ring-[#1f2937]">
        <CloudOff className="size-3.5" />Offline · {queued} to sync
      </span>
    );
  if (queued > 0 || syncing)
    return (
      <span className="badge shrink-0 bg-amber-50 text-amber-800 ring-amber-200">
        <Loader2 className="size-3.5 animate-spin" />Syncing{queued ? ` ${queued}` : ""}
      </span>
    );
  return (
    <span className="badge shrink-0 bg-emerald-50 text-emerald-700 ring-emerald-200">
      <Check className="size-3.5" />Saved
    </span>
  );
}

/** Two big buttons, e.g. Boarded / Absent. Tapping the active one clears it (for passengers). */
function Toggle({
  value,
  yes,
  no,
  onYes,
  onNo,
  disabled,
}: {
  value: "yes" | "no" | null;
  yes: string;
  no: string;
  onYes: () => void;
  onNo: () => void;
  disabled?: boolean;
}) {
  const base = "flex h-10 items-center gap-1.5 px-3 text-sm font-semibold transition-colors disabled:opacity-60";
  return (
    <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-surface shadow-xs">
      <button
        disabled={disabled}
        aria-pressed={value === "yes"}
        className={`${base} ${value === "yes" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"}`}
        onClick={onYes}
      >
        <UserCheck className="size-4" />{yes}
      </button>
      <button
        disabled={disabled}
        aria-pressed={value === "no"}
        className={`${base} border-l border-slate-200 ${value === "no" ? "bg-red-600 text-white" : "text-slate-600 hover:bg-red-50 hover:text-red-700"}`}
        onClick={onNo}
      >
        <UserX className="size-4" />{no}
      </button>
    </div>
  );
}

function TimeButton({ icon: Icon, label, at, onSet }: { icon: typeof Flag; label: string; at: string | null; onSet: (v: string | null) => void }) {
  return at ? (
    <button
      className="btn h-11 border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
      onClick={async () => {
        if (await confirmDialog({ title: `Clear the ${label.toLowerCase()} time?`, body: `Recorded at ${prettyTime(at)}.`, confirmLabel: "Clear" })) onSet(null);
      }}
    >
      <Icon />{label} {prettyTime(at)}
    </button>
  ) : (
    <button className="btn h-11" onClick={() => onSet(new Date().toISOString())}>
      <Icon />{label}
    </button>
  );
}

function MoveSelect({ snap, current, onPick, compact }: { snap: Snapshot; current: string | null; onPick: (mvId: string) => void; compact?: boolean }) {
  return (
    <select className={`input h-10 w-auto text-xs ${compact ? "max-w-24" : ""}`} value="" onChange={(e) => e.target.value && onPick(e.target.value)} aria-label="Move to vehicle">
      <option value="">Move…</option>
      {snap.vehicles
        .filter((v) => v.state === "MOVING" && v.id !== current)
        .map((v) => {
          const free = seats(v) - seatedIn(snap, v.id).length;
          return (
            <option key={v.id} value={v.id} disabled={free <= 0}>
              {v.vehicleId} ({free} free)
            </option>
          );
        })}
    </select>
  );
}
