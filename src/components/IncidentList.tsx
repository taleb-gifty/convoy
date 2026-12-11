import Link from "next/link";
import { ShieldCheck, Trash2 } from "lucide-react";
import { prettyDate, prettyDateTime } from "@/lib/format";
import { CATEGORY_LABEL, SEVERITY_LABEL, SEVERITY_TONE } from "@/lib/incidents";
import { deleteIncidentAction } from "@/server/incidents";
import { ConfirmButton } from "./ConfirmButton";

export type IncidentItem = {
  id: string;
  category: keyof typeof CATEGORY_LABEL;
  severity: keyof typeof SEVERITY_LABEL;
  description: string;
  vehicleCode: string | null;
  occurredAt: Date;
  reportedByName: string | null;
  movement?: { id: string; date: Date; time: string; from: string; to: string };
};

/** Incidents as a list. With `movement` set on each item, each links to its movement. */
export function IncidentList({ items, canDelete, empty = "No incidents reported." }: { items: IncidentItem[]; canDelete?: boolean; empty?: string }) {
  if (items.length === 0)
    return (
      <p className="flex items-center gap-2 px-5 py-4 text-sm text-slate-500">
        <ShieldCheck className="size-4 text-emerald-600" />
        {empty}
      </p>
    );
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((i) => (
        <li key={i.id} className="flex gap-3 px-5 py-3.5">
          <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${i.severity === "HIGH" ? "bg-red-500" : i.severity === "MEDIUM" ? "bg-amber-500" : "bg-slate-400"}`} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">{CATEGORY_LABEL[i.category]}</span>
              <span className={`badge ${SEVERITY_TONE[i.severity]}`}>{SEVERITY_LABEL[i.severity]}</span>
              {i.vehicleCode && <span className="kbd">{i.vehicleCode}</span>}
            </div>
            <p className="mt-1 text-sm whitespace-pre-line text-slate-700">{i.description}</p>
            <p className="mt-1 text-xs text-slate-500">
              {prettyDateTime(i.occurredAt)}
              {i.reportedByName ? ` · reported by ${i.reportedByName}` : ""}
              {i.movement && (
                <>
                  {" · "}
                  <Link className="link" href={`/movements/${i.movement.id}`}>
                    {i.movement.from} → {i.movement.to}, {prettyDate(i.movement.date)} {i.movement.time}
                  </Link>
                </>
              )}
            </p>
          </div>
          {canDelete && (
            <form action={deleteIncidentAction}>
              <input type="hidden" name="id" value={i.id} />
              <ConfirmButton className="btn btn-ghost btn-icon btn-sm text-slate-400 hover:text-red-600" ariaLabel="Delete incident" title="Delete this incident?" body="Use this only for incidents recorded by mistake." confirmLabel="Delete">
                <Trash2 />
              </ConfirmButton>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
