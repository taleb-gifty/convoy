import Link from "next/link";
import { db } from "@/lib/db";
import { prettyDate } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";

export const metadata = { title: "Movements" };

export default async function MovementsPage({ searchParams }: PageProps<"/movements">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const movements = await db.movement.findMany({
    where: status ? { status: status as never } : {},
    include: {
      fromCity: true,
      toCity: true,
      file: true,
      _count: { select: { assignments: { where: { role: "PASSENGER" } } } },
    },
    orderBy: [{ date: "desc" }, { time: "desc" }],
    take: 300,
  });
  const filters = ["", "DRAFT", "FINALIZED", "BOARDING", "COMPLETED"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">Movements</h1>
        <Link href="/movements/new" className="btn btn-primary">New movement</Link>
      </div>
      <div className="flex flex-wrap gap-1">
        {filters.map((f) => (
          <Link key={f} href={f ? `/movements?status=${f}` : "/movements"} className={`btn btn-sm ${status === f ? "btn-primary" : ""}`}>
            {f ? f[0] + f.slice(1).toLowerCase() : "All"}
          </Link>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead>
            <tr><th>Date</th><th>Time</th><th>Route</th><th>File</th><th className="num">Passengers</th><th>Status</th></tr>
          </thead>
          <tbody>
            {movements.length === 0 && <tr><td colSpan={6} className="muted">No movements.</td></tr>}
            {movements.map((m) => (
              <tr key={m.id}>
                <td><Link className="text-brand-700 hover:underline" href={`/movements/${m.id}`}>{prettyDate(m.date)}</Link></td>
                <td>{m.time}</td>
                <td>{m.fromCity.name} → {m.toCity.name}</td>
                <td className="font-mono text-xs">{m.file.filename}</td>
                <td className="num">{m._count.assignments}</td>
                <td><StatusBadge status={m.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
