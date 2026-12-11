import { STATUS_LABEL } from "@/lib/format";

const COLORS: Record<string, [string, string]> = {
  DRAFT: ["bg-slate-50 text-slate-700 ring-slate-200", "bg-slate-400"],
  FINALIZED: ["bg-brand-50 text-brand-800 ring-brand-200", "bg-brand-500"],
  BOARDING: ["bg-amber-50 text-amber-800 ring-amber-200", "bg-amber-500"],
  COMPLETED: ["bg-emerald-50 text-emerald-800 ring-emerald-200", "bg-emerald-500"],
  PLANNED: ["bg-slate-50 text-slate-700 ring-slate-200", "bg-slate-400"],
  BOARDED: ["bg-emerald-50 text-emerald-800 ring-emerald-200", "bg-emerald-500"],
  ABSENT: ["bg-red-50 text-red-800 ring-red-200", "bg-red-500"],
  NOT_CHECKED_IN: ["bg-amber-50 text-amber-800 ring-amber-200", "bg-amber-500"],
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const [cls, dot] = COLORS[status] ?? COLORS.DRAFT;
  return (
    <span className={`badge ${cls}`}>
      <span className={`size-1.5 rounded-full ${dot}`} />
      {label ?? STATUS_LABEL[status] ?? status}
    </span>
  );
}
