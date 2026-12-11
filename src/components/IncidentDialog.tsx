"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TriangleAlert, X } from "lucide-react";
import { reportIncident } from "@/server/incidents";
import { CATEGORY_LABEL, INCIDENT_CATEGORIES, INCIDENT_SEVERITIES, SEVERITY_LABEL } from "@/lib/incidents";
import { toast } from "./feedback";
import { Spinner } from "./forms";

/** A button that opens a form to report an incident on a movement. Needs a connection. */
export function IncidentDialog({
  movementId,
  vehicles,
  className = "btn",
  label = "Report an incident",
}: {
  movementId: string;
  vehicles: { code: string; label: string }[];
  className?: string;
  label?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function close() {
    ref.current?.close();
    setError(null);
  }

  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>
        <TriangleAlert />{label}
      </button>
      <dialog
        ref={ref}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-slate-200 bg-surface p-0 text-ink shadow-2xl"
        onClose={() => setError(null)}
      >
        <form
          ref={formRef}
          className="grid gap-4 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            if (!navigator.onLine) {
              setError("You're offline. Report the incident once you have a connection.");
              return;
            }
            start(async () => {
              try {
                const r = await reportIncident(fd);
                if (!r.ok) return setError(r.message);
                formRef.current?.reset();
                close();
                toast(r.message);
                router.refresh();
              } catch {
                setError("Couldn't reach the server. Try again when the connection is back.");
              }
            });
          }}
        >
          <input type="hidden" name="movementId" value={movementId} />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200"><TriangleAlert className="size-5" /></span>
              <div>
                <h2 className="h2">Report an incident</h2>
                <p className="text-sm text-slate-500">It is recorded on this movement and shows in Statistics.</p>
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Close" onClick={close}><X /></button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="label">What happened
              <select className="input" name="category" required defaultValue="">
                <option value="" disabled>Choose…</option>
                {INCIDENT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
              </select>
            </label>
            <label className="label">How serious
              <select className="input" name="severity" defaultValue="LOW">
                {INCIDENT_SEVERITIES.map((s) => <option key={s} value={s}>{SEVERITY_LABEL[s]}</option>)}
              </select>
            </label>
            <label className="label">Vehicle (optional)
              <select className="input" name="vehicleCode" defaultValue="">
                <option value="">Whole convoy</option>
                {vehicles.map((v) => <option key={v.code} value={v.code}>{v.label}</option>)}
              </select>
            </label>
            <label className="label">Time (optional)
              <input className="input" type="time" name="time" />
            </label>
          </div>
          <label className="label">Description
            <textarea className="input h-28 resize-y py-2" name="description" required minLength={3} maxLength={2000} placeholder="What happened, where, and what was done about it." />
          </label>
          <p className="-mt-2 text-xs text-slate-500">Leave the time empty to use the current time.</p>

          {error && <p className="flex items-start gap-1.5 text-sm text-red-700" role="alert"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{error}</p>}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button type="button" className="btn" onClick={close}>Cancel</button>
            <button className="btn btn-primary" disabled={pending}>{pending && <Spinner />}Save incident</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
