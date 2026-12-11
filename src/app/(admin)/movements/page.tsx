import Link from "next/link";
import { ChevronRight, Plus, Route as RouteIcon } from "lucide-react";
import { db } from "@/lib/db";
import { prettyDate } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState, PageHeader, Route } from "@/components/ui";

export const metadata = { title: "Movements" };

const FILTERS = [
  ["", "All"],
  ["DRAFT", "Drafts"],
  ["FINALIZED", "Finalized"],
  ["BOARDING", "Boarding"],
  ["COMPLETED", "Completed"],
] as const;

export default async function MovementsPage({ searchParams }: PageProps<"/movements">) {
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const [movements, counts] = await Promise.all([
    db.movement.findMany({
      where: status ? { status: status as never } : {},
      include: {
        fromCity: true,
        toCity: true,
        file: true,
        vehicles: { select: { state: true } },
        _count: { select: { assignments: { where: { role: "PASSENGER" } } } },
      },
      orderBy: [{ date: "desc" }, { time: "desc" }],
      take: 300,
    }),
    db.movement.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => (s ? (counts.find((c) => c.status === s)?._count ?? 0) : counts.reduce((n, c) => n + c._count, 0));

  return (
    <>
      <PageHeader
        title="Movements"
        description="Every trip between cities, from draft seating to finished check-in."
        actions={<Link href="/movements/new" className="btn btn-primary"><Plus />New movement</Link>}
      />

      <div className="mb-4 overflow-x-auto">
        <nav className="segmented" aria-label="Filter by status">
          {FILTERS.map(([f, label]) => (
            <Link key={f} href={f ? `/movements?status=${f}` : "/movements"} aria-current={status === f ? "page" : undefined}>
              {label} <span className="ml-1 text-xs text-slate-400 tabular-nums">{count(f)}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="card-flush">
        {movements.length === 0 ? (
          <EmptyState
            icon={RouteIcon}
            title={status ? "No movements with this status" : "No movements yet"}
            action={!status && <Link href="/movements/new" className="btn btn-primary"><Plus />New movement</Link>}
          >
            {!status && "Upload a passenger file, then create a movement from it. Seating is done for you."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr><th>Date</th><th>Route</th><th className="num">Passengers</th><th className="num">Vehicles</th><th>Passenger file</th><th>Status</th><th className="w-8" /></tr>
              </thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id} className="group relative cursor-pointer">
                    <td className="whitespace-nowrap">
                      <Link href={`/movements/${m.id}`} className="font-semibold text-ink after:absolute after:inset-0">{prettyDate(m.date)}</Link>
                      <div className="text-xs text-slate-500">{m.time}</div>
                    </td>
                    <td className="font-medium whitespace-nowrap"><Route from={m.fromCity.name} to={m.toCity.name} /></td>
                    <td className="num">{m._count.assignments}</td>
                    <td className="num">{m.vehicles.filter((v) => v.state === "MOVING").length}</td>
                    <td className="font-mono text-xs text-slate-500">{m.file.filename}</td>
                    <td><StatusBadge status={m.status} /></td>
                    <td><ChevronRight className="size-4 text-slate-300 group-hover:text-slate-500" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
