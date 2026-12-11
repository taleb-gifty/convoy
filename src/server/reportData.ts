import "server-only";
import { db } from "@/lib/db";
import { dateFromYmd, ymd } from "@/lib/format";
import type { ReportMovement } from "@/lib/report";

/** Completed movements (onboarding finished) between two dates inclusive, optionally for one route. */
export async function completedMovements(fromYmd: string, toYmd: string, routeKey?: string): Promise<ReportMovement[]> {
  const ms = await db.movement.findMany({
    where: { status: "COMPLETED", date: { gte: dateFromYmd(fromYmd), lte: dateFromYmd(toYmd) } },
    include: { fromCity: true, toCity: true, vehicles: true, assignments: true },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });
  return ms
    .filter((m) => !routeKey || `${m.fromCityId}>${m.toCityId}` === routeKey)
    .map((m) => ({
      id: m.id,
      date: ymd(m.date),
      time: m.time,
      from: m.fromCity.name,
      to: m.toCity.name,
      vehicles: m.vehicles.map((v) => ({ state: v.state, driverId: v.driverId })),
      assignments: m.assignments.map((a) => ({ personId: a.personId, fullName: a.fullName, role: a.role, status: a.status })),
    }));
}

export function monthBounds(month: string): { from: string; to: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return null;
  const y = +m[1];
  const mo = +m[2];
  if (mo < 1 || mo > 12) return null;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { from: `${m[1]}-${m[2]}-01`, to: `${m[1]}-${m[2]}-${String(last).padStart(2, "0")}` };
}

export async function routeOptions() {
  const pairs = await db.movement.findMany({
    distinct: ["fromCityId", "toCityId"],
    select: { fromCityId: true, toCityId: true, fromCity: { select: { name: true } }, toCity: { select: { name: true } } },
  });
  return pairs.map((p) => ({ key: `${p.fromCityId}>${p.toCityId}`, label: `${p.fromCity.name} → ${p.toCity.name}` }));
}
