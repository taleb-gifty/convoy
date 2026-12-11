import { Bus, ChevronRight, ClipboardCheck, Users } from "lucide-react";
import { db } from "@/lib/db";
import { dateFromYmd, prettyDate, todayYmd } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { EmptyState, Route } from "@/components/ui";
import { SaveOffline } from "./SaveOffline";

export const metadata = { title: "Check-in" };

export default async function CheckinList() {
  const todayStr = todayYmd();
  const today = dateFromYmd(todayStr);
  const from = new Date(today.getTime() - 2 * 86400_000);
  const to = new Date(today.getTime() + 7 * 86400_000);
  const movements = await db.movement.findMany({
    where: { status: { not: "DRAFT" }, date: { gte: from, lte: to } },
    include: { fromCity: true, toCity: true, _count: { select: { assignments: true, vehicles: true } } },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="h1">Movements to check in</h1>
        <p className="mt-1 text-sm text-slate-500">From 2 days ago to a week ahead. Open this page while online and they&apos;re saved on this phone for use without a connection.</p>
      </div>
      <SaveOffline ids={movements.filter((m) => m.status !== "COMPLETED").map((m) => m.id)} />
      {movements.length === 0 && (
        <div className="card">
          <EmptyState icon={ClipboardCheck} title="Nothing to check in">Movements appear here once an admin finalizes them.</EmptyState>
        </div>
      )}
      <ul className="space-y-3">
        {movements.map((m) => {
          const isToday = m.date.toISOString().slice(0, 10) === todayStr;
          return (
            <li key={m.id}>
              {/* Plain link: a full page load lets the offline cache keep this page. */}
              <a href={`/checkin/${m.id}`} className={`group flex items-center gap-4 rounded-xl border bg-surface p-4 shadow-xs transition-all hover:shadow-md ${isToday ? "border-brand-300 ring-1 ring-brand-200" : "border-slate-200"}`}>
                <div className={`flex w-14 shrink-0 flex-col items-center rounded-lg py-1.5 ${isToday ? "bg-brand-600 text-white" : "bg-slate-100 text-ink"}`}>
                  <span className="text-[10px] font-semibold uppercase opacity-80">{isToday ? "Today" : prettyDate(m.date).split(",")[0]}</span>
                  <span className="text-lg leading-tight font-bold">{m.time}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-ink"><Route from={m.fromCity.name} to={m.toCity.name} /></div>
                  <div className="text-sm text-slate-500">{prettyDate(m.date)}</div>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1"><Users className="size-3.5" />{m._count.assignments} people</span>
                    <span className="flex items-center gap-1"><Bus className="size-3.5" />{m._count.vehicles} vehicles</span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge status={m.status} />
                  <ChevronRight className="size-5 text-slate-300 group-hover:text-brand-500" />
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
