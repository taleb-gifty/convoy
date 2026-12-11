import type { Issue } from "@/lib/validate";

export function IssueList({ issues, tone }: { issues: Issue[]; tone: "error" | "warning" }) {
  const cls = tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900";
  return (
    <ul className={`max-h-72 space-y-1 overflow-auto rounded-md border p-3 text-sm ${cls}`}>
      {issues.map((e, i) => (
        <li key={i}>
          {e.line !== null && <span className="font-mono text-xs">Line {e.line}: </span>}
          {e.message}
        </li>
      ))}
    </ul>
  );
}
