"use client";

import { useActionState } from "react";
import { ArrowRight, CalendarDays, FileSpreadsheet, RotateCcw, UserPlus, Users } from "lucide-react";
import { importPassengerFile, previewPassengerFile, type PassengerUploadState } from "@/server/passengers";
import { Submit } from "@/components/forms";
import { FileDrop } from "@/components/FileDrop";
import { IssueList } from "@/components/IssueList";
import { Alert } from "@/components/ui";
import { prettyDate } from "@/lib/format";

export function PassengerUpload() {
  const [state, action] = useActionState<PassengerUploadState, FormData>(
    (prev, fd) => (fd.get("intent") === "import" ? importPassengerFile(prev, fd) : fd.get("intent") === "reset" ? Promise.resolve({ step: "idle" }) : previewPassengerFile(prev, fd)),
    { step: "idle" },
  );

  return (
    <div className="card">
      <div className="mb-4">
        <h2 className="h2">Upload a passenger list</h2>
        <p className="mt-1 text-sm text-slate-500">
          The file is checked before anything is saved. Drivers come from the vehicle file and must not be listed here.
        </p>
      </div>

      {state.step !== "preview" && (
        <form action={action}>
          <FileDrop
            hint={<>Columns <code className="kbd">passenger_id, full_name, age</code> · filename ends with the date, e.g. <code className="kbd">passengers_2026-12-14.csv</code></>}
          />
        </form>
      )}

      {state.step === "errors" && (
        <div className="mt-4 space-y-3">
          <Alert tone="error" title={`${state.filename || "This file"} can't be imported`}>Fix the problems below and upload it again. Nothing was saved.</Alert>
          <IssueList issues={state.errors} tone="error" />
        </div>
      )}

      {state.step === "preview" && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex size-10 items-center justify-center rounded-lg bg-surface text-brand-600 shadow-xs ring-1 ring-slate-200"><FileSpreadsheet className="size-5" /></div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-sm font-medium text-ink">{state.filename}</div>
              <div className="text-xs text-emerald-700">Checked, ready to import</div>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Fact icon={CalendarDays} label="Movement date" value={prettyDate(state.date)} />
            <Fact icon={Users} label="Passengers" value={state.count} />
            <Fact icon={UserPlus} label="New people" value={state.newPeople} />
          </div>
          {state.sameDateFiles > 0 && (
            <Alert tone="info">
              {state.sameDateFiles} file{state.sameDateFiles > 1 ? "s" : ""} for this date already uploaded. That&apos;s fine for a different movement or a corrected list.
            </Alert>
          )}
          {state.warnings.length > 0 && (
            <div className="space-y-2">
              <div className="text-sm font-medium text-amber-800">{state.warnings.length} thing{state.warnings.length > 1 ? "s" : ""} to check</div>
              <IssueList issues={state.warnings} tone="warning" />
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <form action={action}>
              <input type="hidden" name="intent" value="reset" />
              <button className="btn"><RotateCcw />Choose another file</button>
            </form>
            <form action={action}>
              <input type="hidden" name="intent" value="import" />
              <input type="hidden" name="text" value={state.text} />
              <input type="hidden" name="filename" value={state.filename} />
              <Submit pendingText="Importing…">Import and create movement<ArrowRight /></Submit>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-center gap-1.5 text-xs text-slate-500"><Icon className="size-3.5" />{label}</div>
      <div className="mt-1 text-lg font-bold text-ink tabular-nums">{value}</div>
    </div>
  );
}
