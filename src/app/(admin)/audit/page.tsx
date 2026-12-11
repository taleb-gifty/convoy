import Link from "next/link";
import { ChevronLeft, ChevronRight, ScrollText } from "lucide-react";
import { db } from "@/lib/db";
import { prettyDateTime } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Audit log" };

const PAGE = 100;
const GROUPS: [string, string][] = [
  ["", "All"], ["auth", "Sign-in"], ["vehicle", "Vehicles"], ["passengers", "Passenger files"], ["movement", "Movements"],
  ["seating", "Seating"], ["checkin", "Check-in"], ["user", "Users"], ["city", "Cities"],
];

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page) || 0);
  const action = typeof sp.action === "string" ? sp.action : "";
  const where = action ? { action: { startsWith: action } } : {};
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { at: "desc" }, skip: page * PAGE, take: PAGE }),
    db.auditLog.count({ where }),
  ]);
  const link = (p: number) => `/audit?page=${p}${action ? `&action=${action}` : ""}`;

  return (
    <>
      <PageHeader title="Audit log" description="Every change made in the app, who made it and when." />
      <nav className="segmented mb-4 flex-wrap">
        {GROUPS.map(([k, l]) => (
          <Link key={k} href={k ? `/audit?action=${k}` : "/audit"} aria-current={action === k ? "page" : undefined}>{l}</Link>
        ))}
      </nav>
      <div className="card-flush">
        {rows.length === 0 ? (
          <EmptyState icon={ScrollText} title="Nothing logged">No entries for this filter.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap text-slate-600">{prettyDateTime(r.at)}</td>
                    <td className="whitespace-nowrap">{r.userEmail ?? <span className="text-slate-400">System</span>}</td>
                    <td><code className="kbd">{r.action}</code></td>
                    <td className="text-sm">
                      {r.entity === "Movement" && r.entityId ? <Link className="link" href={`/movements/${r.entityId}`}>Movement</Link> : r.entity}
                    </td>
                    <td className="max-w-md truncate font-mono text-xs text-slate-500" title={r.details ? JSON.stringify(r.details) : ""}>
                      {r.details ? JSON.stringify(r.details) : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm">
          <span className="text-slate-500">
            {total ? `${page * PAGE + 1}–${Math.min(total, (page + 1) * PAGE)} of ${total}` : "0 entries"}
          </span>
          <div className="flex gap-2">
            {page > 0 && <Link className="btn btn-sm" href={link(page - 1)}><ChevronLeft />Newer</Link>}
            {(page + 1) * PAGE < total && <Link className="btn btn-sm" href={link(page + 1)}>Older<ChevronRight /></Link>}
          </div>
        </div>
      </div>
    </>
  );
}
