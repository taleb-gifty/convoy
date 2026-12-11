import { AlertTriangle, XCircle } from "lucide-react";
import type { Issue } from "@/lib/validate";

export function IssueList({ issues, tone }: { issues: Issue[]; tone: "error" | "warning" }) {
  const err = tone === "error";
  const Icon = err ? XCircle : AlertTriangle;
  return (
    <ul className={`max-h-72 divide-y overflow-auto rounded-xl border text-sm ${err ? "divide-red-100 border-red-200 bg-red-50/60 text-red-900" : "divide-amber-100 border-amber-200 bg-amber-50/60 text-amber-950"}`}>
      {issues.map((e, i) => (
        <li key={i} className="flex gap-2.5 px-3.5 py-2">
          <Icon className={`mt-0.5 size-4 shrink-0 ${err ? "text-red-500" : "text-amber-500"}`} />
          <span>
            {e.line !== null && <span className="mr-1.5 rounded bg-surface/70 px-1.5 py-0.5 font-mono text-[11px] ring-1 ring-black/5">Line {e.line}</span>}
            {e.message}
          </span>
        </li>
      ))}
    </ul>
  );
}
