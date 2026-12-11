"use client";

import { useActionState } from "react";
import { Check, CirclePlus, CircleMinus, PenLine, RotateCcw, Minus } from "lucide-react";
import { applyVehicleFile, previewVehicleFile, type VehicleUploadState } from "@/server/vehicles";
import { Submit } from "@/components/forms";
import { FileDrop } from "@/components/FileDrop";
import { IssueList } from "@/components/IssueList";
import { Alert } from "@/components/ui";

const KIND = {
  added: { icon: CirclePlus, cls: "text-emerald-700", label: "New" },
  changed: { icon: PenLine, cls: "text-brand-700", label: "Changed" },
  reactivated: { icon: RotateCcw, cls: "text-brand-700", label: "Back in service" },
  deactivated: { icon: CircleMinus, cls: "text-red-700", label: "Taken out of service" },
  unchanged: { icon: Minus, cls: "text-slate-400", label: "No change" },
} as const;

export function VehicleUpload({ hasFleet }: { hasFleet: boolean }) {
  const [state, action] = useActionState<VehicleUploadState, FormData>(
    (prev, fd) => (fd.get("intent") === "apply" ? applyVehicleFile(prev, fd) : fd.get("intent") === "reset" ? Promise.resolve({ step: "idle" }) : previewVehicleFile(prev, fd)),
    { step: "idle" },
  );
  const changes = state.step === "preview" ? state.changes.filter((c) => c.kind !== "unchanged") : [];

  return (
    <div className="card">
      <h2 className="h2">{hasFleet ? "Update the fleet" : "Upload the vehicle file"}</h2>
      <p className="mt-1 mb-4 text-sm text-slate-500">
        You see every change before it&apos;s applied. Vehicles missing from the file are taken out of service; past movements keep their own copy.
      </p>

      {state.step !== "preview" && (
        <form action={action}>
          <FileDrop hint={<>Columns <code className="kbd">vehicle_id, make, capacity_incl_driver, plate, driver_employee_id, driver_name</code></>} />
        </form>
      )}

      {state.step === "errors" && (
        <div className="mt-4 space-y-3">
          <Alert tone="error" title={`${state.filename || "This file"} can't be used`}>Nothing was changed. Fix the problems below and upload again.</Alert>
          <IssueList issues={state.errors} tone="error" />
        </div>
      )}

      {state.step === "done" && <Alert tone="success" className="mt-4" title="Fleet updated">{state.message}</Alert>}

      {state.step === "preview" && (
        <div className="space-y-4">
          <p className="text-sm text-ink">
            <span className="font-mono font-medium">{state.filename}</span> has {state.count} vehicles.{" "}
            {changes.length === 0 ? "Nothing changes." : `${changes.length} change${changes.length > 1 ? "s" : ""}:`}
          </p>
          {changes.length > 0 && (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-auto rounded-xl border border-slate-200 text-sm">
              {changes.map((c) => {
                const k = KIND[c.kind as keyof typeof KIND];
                return (
                  <li key={c.vehicleId} className="flex items-start gap-3 px-3.5 py-2.5">
                    <k.icon className={`mt-0.5 size-4 shrink-0 ${k.cls}`} />
                    <span className="font-mono font-semibold text-ink">{c.vehicleId}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`font-medium ${k.cls}`}>{k.label}</span>
                      {c.detail && <span className="text-slate-600">: {c.detail}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <form action={action}>
              <input type="hidden" name="intent" value="reset" />
              <button className="btn"><RotateCcw />Cancel</button>
            </form>
            <form action={action}>
              <input type="hidden" name="intent" value="apply" />
              <input type="hidden" name="text" value={state.text} />
              <input type="hidden" name="filename" value={state.filename} />
              <Submit pendingText="Applying…"><Check />Apply to fleet</Submit>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
