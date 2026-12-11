"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { FileUp } from "lucide-react";
import { Spinner } from "./forms";

/**
 * Drop zone for a CSV file inside a <form>. Picking or dropping a file submits
 * the form right away, so checking a file is one step.
 */
export function FileDrop({ hint, name = "file" }: { hint: React.ReactNode; name?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [picked, setPicked] = useState("");
  const { pending } = useFormStatus();

  function submit(files: FileList | null) {
    if (!files?.length || !input.current) return;
    setPicked(files[0].name);
    input.current.form?.requestSubmit();
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!input.current || !e.dataTransfer.files.length) return;
        input.current.files = e.dataTransfer.files;
        submit(e.dataTransfer.files);
      }}
      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
        over ? "border-brand-500 bg-brand-50" : "border-slate-200 bg-slate-50/60 hover:border-brand-300 hover:bg-brand-50/40"
      } ${pending ? "pointer-events-none opacity-70" : ""}`}
    >
      <div className="flex size-11 items-center justify-center rounded-full bg-surface text-brand-600 shadow-sm ring-1 ring-slate-200">
        {pending ? <Spinner className="size-5" /> : <FileUp className="size-5" />}
      </div>
      <div className="text-sm">
        {pending ? (
          <span className="font-medium text-ink">Checking {picked}…</span>
        ) : (
          <>
            <span className="font-semibold text-brand-600">Choose a CSV file</span>
            <span className="text-slate-600"> or drag it here</span>
          </>
        )}
      </div>
      <div className="text-xs text-slate-500">{hint}</div>
      <input ref={input} type="file" name={name} accept=".csv,text/csv" required className="sr-only" onChange={(e) => submit(e.target.files)} />
    </label>
  );
}
