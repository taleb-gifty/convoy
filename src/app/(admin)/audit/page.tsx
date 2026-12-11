import Link from "next/link";
import { db } from "@/lib/db";
import { prettyDateTime } from "@/lib/format";

export const metadata = { title: "Audit log" };

const PAGE = 100;

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  const sp = await searchParams;
  const page = Math.max(0, Number(sp.page) || 0);
  const action = typeof sp.action === "string" ? sp.action : "";
  const where = action ? { action: { startsWith: action } } : {};
  const [rows, total] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { at: "desc" }, skip: page * PAGE, take: PAGE }),
    db.auditLog.count({ where }),
  ]);
  const prefixes = ["", "auth", "vehicle", "passengers", "movement", "seating", "checkin", "user", "city"];

  return (
    <div className="space-y-4">
      <h1 className="h1">Audit log</h1>
      <div className="flex flex-wrap gap-1">
        {prefixes.map((p) => (
          <Link key={p} href={p ? `/audit?action=${p}` : "/audit"} className={`btn btn-sm ${action === p ? "btn-primary" : ""}`}>{p || "All"}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{prettyDateTime(r.at)}</td>
                <td>{r.userEmail ?? "—"}</td>
                <td className="font-mono text-xs">{r.action}</td>
                <td className="text-xs">
                  {r.entity === "Movement" && r.entityId ? <Link className="text-brand-700 hover:underline" href={`/movements/${r.entityId}`}>Movement</Link> : r.entity}
                </td>
                <td className="max-w-md truncate font-mono text-xs text-slate-500" title={r.details ? JSON.stringify(r.details) : ""}>
                  {r.details ? JSON.stringify(r.details) : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-2 text-sm">
        {page > 0 && <Link className="btn btn-sm" href={`/audit?page=${page - 1}${action ? `&action=${action}` : ""}`}>Newer</Link>}
        <span className="muted">{total} entries</span>
        {(page + 1) * PAGE < total && <Link className="btn btn-sm" href={`/audit?page=${page + 1}${action ? `&action=${action}` : ""}`}>Older</Link>}
      </div>
    </div>
  );
}
