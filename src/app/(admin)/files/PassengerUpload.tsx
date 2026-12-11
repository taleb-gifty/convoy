"use client";

import { useActionState } from "react";
import { importPassengerFile, previewPassengerFile, type PassengerUploadState } from "@/server/passengers";
import { Submit } from "@/components/forms";
import { IssueList } from "@/components/IssueList";
import { prettyDate } from "@/lib/format";

export function PassengerUpload() {
  const [state, action] = useActionState<PassengerUploadState, FormData>(
    (prev, fd) => (fd.get("intent") === "import" ? importPassengerFile(prev, fd) : previewPassengerFile(prev, fd)),
    { step: "idle" },
  );

  return (
    <div className="card space-y-3">
      <h2 className="h2">Upload passenger file</h2>
      <p className="muted">
        CSV with columns <code className="text-xs">passenger_id, full_name, age</code>. The filename must end with the movement date,
        for example <code className="text-xs">passengers_2026-12-14.csv</code>. Drivers come from the vehicle file and must not be listed here.
      </p>
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
        <Submit className="btn">Check file</Submit>
      </form>

      {state.step === "errors" && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-red-700">{state.filename || "File"} has problems. Nothing was imported.</p>
          <IssueList issues={state.errors} tone="error" />
        </div>
      )}

      {state.step === "preview" && (
        <div className="space-y-3">
          <p className="text-sm">
            <strong>{state.filename}</strong>: movement date <strong>{prettyDate(state.date)}</strong>, {state.count} passengers
            ({state.newPeople} new to the system).
          </p>
          {state.sameDateFiles > 0 && (
            <p className="text-sm text-amber-800">
              {state.sameDateFiles} file(s) for this date were already uploaded. That&apos;s fine if this is a different movement or a corrected list.
            </p>
          )}
          {state.warnings.length > 0 && <IssueList issues={state.warnings} tone="warning" />}
          <form action={action}>
            <input type="hidden" name="intent" value="import" />
            <input type="hidden" name="text" value={state.text} />
            <input type="hidden" name="filename" value={state.filename} />
            <Submit>Import and create movement</Submit>
          </form>
        </div>
      )}
    </div>
  );
}
