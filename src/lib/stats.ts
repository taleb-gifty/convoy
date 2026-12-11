/** Weekly statistics math, kept pure so it can be tested. Weeks start on Monday. */
import { movementRow, type ReportMovement } from "./report";

export type WeekStats = {
  start: string; // YYYY-MM-DD, a Monday
  convoys: number;
  vehicleTrips: number;
  people: number; // everyone who boarded, drivers included
  passengers: number; // boarded passengers only
  absent: number;
  planned: number;
  incidents: number;
  seriousIncidents: number;
};

const DAY = 86400_000;
const toMs = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const toYmd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function weekStart(ymd: string): string {
  const ms = toMs(ymd);
  const dow = (new Date(ms).getUTCDay() + 6) % 7; // Monday = 0
  return toYmd(ms - dow * DAY);
}

/** The Mondays of the last `count` weeks, oldest first, ending with the week of `today`. */
export function lastWeeks(today: string, count: number): string[] {
  const last = toMs(weekStart(today));
  return Array.from({ length: count }, (_, i) => toYmd(last - (count - 1 - i) * 7 * DAY));
}

export function addDays(ymd: string, days: number): string {
  return toYmd(toMs(ymd) + days * DAY);
}

export function weeklyStats(
  weeks: string[],
  movements: ReportMovement[],
  incidents: { date: string; severity: "LOW" | "MEDIUM" | "HIGH" }[],
): WeekStats[] {
  const byWeek = new Map<string, WeekStats>(
    weeks.map((w) => [w, { start: w, convoys: 0, vehicleTrips: 0, people: 0, passengers: 0, absent: 0, planned: 0, incidents: 0, seriousIncidents: 0 }]),
  );
  for (const m of movements) {
    const w = byWeek.get(weekStart(m.date));
    if (!w) continue;
    const r = movementRow(m);
    w.convoys += 1;
    w.vehicleTrips += r.vehiclesMoved;
    w.people += r.boarded;
    w.passengers += r.passengers;
    w.absent += r.absent;
    w.planned += r.planned;
  }
  for (const i of incidents) {
    const w = byWeek.get(weekStart(i.date));
    if (!w) continue;
    w.incidents += 1;
    if (i.severity === "HIGH") w.seriousIncidents += 1;
  }
  return weeks.map((w) => byWeek.get(w)!);
}

/** Distinct people who boarded at least once. */
export function uniquePeople(movements: ReportMovement[]): number {
  const ids = new Set<string>();
  for (const m of movements) for (const a of m.assignments) if (a.status === "BOARDED") ids.add(a.personId);
  return ids.size;
}
