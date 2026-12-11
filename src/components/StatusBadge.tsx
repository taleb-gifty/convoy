import { STATUS_LABEL } from "@/lib/format";

const COLORS: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700",
  FINALIZED: "bg-blue-100 text-blue-800",
  BOARDING: "bg-amber-100 text-amber-800",
  COMPLETED: "bg-green-100 text-green-800",
  PLANNED: "bg-slate-100 text-slate-700",
  BOARDED: "bg-green-100 text-green-800",
  ABSENT: "bg-red-100 text-red-800",
  NOT_CHECKED_IN: "bg-amber-100 text-amber-800",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${COLORS[status] ?? "bg-slate-100"}`}>{STATUS_LABEL[status] ?? status}</span>;
}
