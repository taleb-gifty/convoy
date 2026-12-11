"use client";

import { useActionState } from "react";
import { applyVehicleFile, previewVehicleFile, type VehicleUploadState } from "@/server/vehicles";
import { Submit } from "@/components/forms";
import { IssueList } from "@/components/IssueList";

const KIND_STYLE: Record<string, string> = {
  added: "text-green-700",
  changed: "text-blue-700",
  reactivated: "text-blue-700",
  deactivated: "text-red-700",
  unchanged: "text-slate-400",
};

export function VehicleUpload() {
  const [state, action] = useActionState<VehicleUploadState, FormData>(
    (prev, fd) => (fd.get("intent") === "apply" ? applyVehicleFile(prev, fd) : previewVehicleFile(prev, fd)),
    { step: "idle" },
  );

  return (
    <div className="card space-y-3">
      <h2 className="h2">Upload vehicle file</h2>
      <p className="muted">
        CSV with columns <code className="text-xs">vehicle_id, make, capacity_incl_driver, plate, driver_employee_id, driver_name</code>.
        Vehicles missing from the file are deactivated. Past movements keep their own copy and don&apos;t change.
      </p>
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
        <Submit className="btn">Check file</Submit>
      </form>

      {state.step === "errors" && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-red-700">{state.filename || "File"} has problems. Nothing was changed.</p>
          <IssueList issues={state.errors} tone="error" />
        </div>
      )}

      {state.step === "done" && <p className="text-sm text-green-700">{state.message}</p>}

      {state.step === "preview" && (
        <div className="space-y-2">
          <p className="text-sm">
            <strong>{state.filename}</strong>: {state.count} vehicles. Review the changes, then apply.
          </p>
          <ul className="max-h-72 overflow-auto rounded-md border border-slate-200 p-3 text-sm">
            {state.changes.map((c) => (
              <li key={c.vehicleId} className={KIND_STYLE[c.kind]}>
                <span className="font-mono">{c.vehicleId}</span> {c.kind}
                {c.detail && `: ${c.detail}`}
              </li>
            ))}
          </ul>
          <form action={action}>
            <input type="hidden" name="intent" value="apply" />
            <input type="hidden" name="text" value={state.text} />
            <input type="hidden" name="filename" value={state.filename} />
            <Submit>Apply to fleet</Submit>
          </form>
        </div>
      )}
    </div>
  );
}
