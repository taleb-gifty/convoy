"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyLocal, needSeat, seatedIn, seats, suggestVehicle, type Op, type Snapshot } from "@/lib/checkin";
import { dequeue, enqueue, loadSnapshot, pending, saveSnapshot } from "@/lib/offlineStore";
import { prettyDate, prettyTime } from "@/lib/format";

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
      setNotice({ tone: "error", text: err });
      return;
    }
    setNotice(null);
    setSnap(next);
    await enqueue(movementId, op);
    setQueued((n) => n + 1);
    sync();
  }

  if (loadError && !snap) return <div className="card text-red-700">{loadError}</div>;
  if (!snap) return <div className="card muted">Loading…</div>;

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

  return (
    <div className="space-y-3 pb-24">
      <div className="card space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold">{m.from} → {m.to}</h1>
            <div className="text-sm text-slate-600">{prettyDate(m.date)} · {m.time}</div>
          </div>
          <SyncPill online={online && reachable} queued={queued} syncing={syncing} />
        </div>
        <div className="grid grid-cols-4 gap-2 text-center text-sm">
          <Count label="Boarded" n={boarded} tone="text-green-700" />
          <Count label="Absent" n={absent} tone="text-red-700" />
          <Count label={locked ? "Not checked in" : "Not marked"} n={locked ? notChecked : unmarked} tone="text-amber-700" />
          <Count label="Total" n={people.length} tone="" />
        </div>
        {locked && <p className="rounded-md bg-green-50 p-2 text-sm text-green-800">Onboarding finished. Only departure and arrival times can still be recorded.</p>}
      </div>

      {notice && (
        <div className={`rounded-md border p-3 text-sm ${notice.tone === "error" ? "border-red-300 bg-red-50 text-red-800" : "border-slate-200 bg-white"}`}>
          {notice.text} <button className="ml-2 underline" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}

      {homeless.length > 0 && !locked && (
        <div className="card space-y-2 border-amber-300 bg-amber-50">
          <h2 className="h2">Need a seat ({homeless.length})</h2>
          <p className="text-sm text-amber-900">Their vehicle is parked or they have no vehicle. Move each one to a vehicle with free seats.</p>
          {homeless.map((a) => {
            const sug = suggestVehicle(snap);
            const sugV = snap.vehicles.find((v) => v.id === sug);
            return (
              <div key={a.id} className="flex flex-wrap items-center gap-2 rounded-md bg-white p-2">
                <span className="font-medium">{a.fullName}</span>
                <span className="text-xs text-slate-500">{a.personId}</span>
                <div className="ml-auto flex gap-1">
                  {sugV ? (
                    <button className="btn btn-primary btn-sm" onClick={() => act({ op: "move", assignmentId: a.id, movementVehicleId: sugV.id })}>
                      Move to {sugV.vehicleId}
                    </button>
                  ) : (
                    <span className="text-sm text-red-700">No free seats</span>
                  )}
                  <MoveSelect snap={snap} current={a.movementVehicleId} onPick={(v) => act({ op: "move", assignmentId: a.id, movementVehicleId: v })} />
                  <StatusButtons status={a.status} onSet={(s) => act({ op: "status", assignmentId: a.id, status: s })} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <input className="input" placeholder="Search name or ID…" value={query} onChange={(e) => setQuery(e.target.value)} />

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
        return (
          <section key={v.id} className={`card space-y-2 ${parked ? "bg-slate-50" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold">{v.vehicleId} · {v.make} <span className="text-sm font-normal text-slate-500">{v.plate}</span></div>
              </div>
              <div className="text-sm tabular-nums text-slate-600">{parked ? "Parked" : `${seatedIn(snap, v.id).length}/${seats(v)}`}</div>
            </div>

            {driver && driver.role === "DRIVER" ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 p-2">
                <span className="text-xs font-medium uppercase text-slate-500">Driver</span>
                <span className="font-medium">{driver.fullName}</span>
                <div className="ml-auto flex gap-1">
                  <button
                    disabled={locked}
                    className={`btn ${driver.status === "BOARDED" ? "border-green-600 bg-green-600 text-white" : ""}`}
                    onClick={() => act({ op: "driver", movementVehicleId: v.id, present: true })}
                  >
                    Present
                  </button>
                  <button
                    disabled={locked}
                    className={`btn ${driver.status === "ABSENT" ? "border-red-600 bg-red-600 text-white" : ""}`}
                    onClick={() => {
                      const affected = riders.filter((a) => a.status !== "ABSENT").length;
                      if (affected && !confirm(`Mark ${driver.fullName} absent? ${v.vehicleId} will be parked and its ${affected} passenger(s) will need another seat.`)) return;
                      act({ op: "driver", movementVehicleId: v.id, present: false });
                    }}
                  >
                    Absent
                  </button>
                </div>
              </div>
            ) : (
              v.driverName && <p className="text-sm text-slate-500">Driver {v.driverName} is riding as a passenger.</p>
            )}

            {!parked && (
              <ul className="divide-y divide-slate-100">
                {shown.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <div className={`truncate font-medium ${a.status === "ABSENT" ? "text-slate-400 line-through" : ""}`}>{a.fullName}</div>
                      <div className="text-xs text-slate-500">{a.personId}</div>
                    </div>
                    {!locked && <MoveSelect snap={snap} current={a.movementVehicleId} onPick={(to) => act({ op: "move", assignmentId: a.id, movementVehicleId: to })} />}
                    <StatusButtons disabled={locked} status={a.status} onSet={(s) => act({ op: "status", assignmentId: a.id, status: s })} />
                  </li>
                ))}
                {shown.length === 0 && <li className="py-2 text-sm text-slate-500">No passengers.</li>}
              </ul>
            )}
          </section>
        );
      })}

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
          <button className="btn" onClick={() => act({ op: "time", field: "departedAt", value: m.departedAt ? null : new Date().toISOString() })}>
            {m.departedAt ? `Departed ${prettyTime(m.departedAt)} ✕` : "Departed now"}
          </button>
          <button className="btn" onClick={() => act({ op: "time", field: "arrivedAt", value: m.arrivedAt ? null : new Date().toISOString() })}>
            {m.arrivedAt ? `Arrived ${prettyTime(m.arrivedAt)} ✕` : "Arrived now"}
          </button>
          {!locked && (
            <button
              className="btn btn-primary ml-auto"
              onClick={() => {
                const extra = [
                  unmarked ? `${unmarked} not marked will be recorded as "not checked in".` : "",
                  homeless.length ? `${homeless.length} still need a seat.` : "",
                ].filter(Boolean).join(" ");
                if (confirm(`Finish onboarding? Check-in will be locked. ${extra}`)) act({ op: "finish" });
              }}
            >
              Finish onboarding
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Count({ label, n, tone }: { label: string; n: number; tone: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-1.5">
      <div className={`text-lg font-semibold tabular-nums ${tone}`}>{n}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}

function SyncPill({ online, queued, syncing }: { online: boolean; queued: number; syncing: boolean }) {
  if (!online) return <span className="badge bg-slate-800 text-white">Offline · {queued} to sync</span>;
  if (queued > 0 || syncing) return <span className="badge bg-amber-100 text-amber-800">Syncing{queued ? ` ${queued}` : ""}…</span>;
  return <span className="badge bg-green-100 text-green-800">Saved</span>;
}

function StatusButtons({ status, onSet, disabled }: { status: string; onSet: (s: "BOARDED" | "ABSENT" | "PLANNED") => void; disabled?: boolean }) {
  return (
    <div className="flex gap-1">
      <button
        disabled={disabled}
        className={`btn min-w-20 ${status === "BOARDED" ? "border-green-600 bg-green-600 text-white" : ""}`}
        onClick={() => onSet(status === "BOARDED" ? "PLANNED" : "BOARDED")}
      >
        Boarded
      </button>
      <button
        disabled={disabled}
        className={`btn min-w-16 ${status === "ABSENT" ? "border-red-600 bg-red-600 text-white" : ""}`}
        onClick={() => onSet(status === "ABSENT" ? "PLANNED" : "ABSENT")}
      >
        Absent
      </button>
    </div>
  );
}

function MoveSelect({ snap, current, onPick }: { snap: Snapshot; current: string | null; onPick: (mvId: string) => void }) {
  return (
    <select className="input w-auto py-1 text-xs" value="" onChange={(e) => e.target.value && onPick(e.target.value)} aria-label="Move to vehicle">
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
