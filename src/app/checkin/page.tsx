import { db } from "@/lib/db";
import { dateFromYmd, prettyDate, todayYmd } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { SaveOffline } from "./SaveOffline";

export const metadata = { title: "Check-in" };

export default async function CheckinList() {
  const today = dateFromYmd(todayYmd());
  const from = new Date(today.getTime() - 2 * 86400_000);
  const to = new Date(today.getTime() + 7 * 86400_000);
  const movements = await db.movement.findMany({
    where: { status: { not: "DRAFT" }, date: { gte: from, lte: to } },
    include: { fromCity: true, toCity: true, _count: { select: { assignments: true, vehicles: true } } },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });

  return (
    <div className="space-y-3">
      <h1 className="h1">Movements to check in</h1>
      <p className="muted">
        Finalized movements from 2 days ago to 7 days ahead. Open this page while online and they&apos;re saved on this device for offline use.
      </p>
      <SaveOffline ids={movements.filter((m) => m.status !== "COMPLETED").map((m) => m.id)} />
      {movements.length === 0 && <div className="card muted">No finalized movements in this period.</div>}
      <ul className="space-y-2">
        {movements.map((m) => (
          <li key={m.id}>
            {/* Plain link: a full page load lets the offline cache keep this page. */}
            <a href={`/checkin/${m.id}`} className="card block hover:border-brand-600">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">
                    {prettyDate(m.date)} · {m.time}
                  </div>
                  <div className="text-sm text-slate-600">
                    {m.fromCity.name} → {m.toCity.name} · {m._count.assignments} people · {m._count.vehicles} vehicles
                  </div>
                </div>
                <StatusBadge status={m.status} />
              </div>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
