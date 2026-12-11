/** Pure report math, shared by the monthly PDF, the reports page and tests. */

export type ReportAssignment = {
  personId: string;
  fullName: string;
  role: "DRIVER" | "PASSENGER";
  status: "PLANNED" | "BOARDED" | "ABSENT" | "NOT_CHECKED_IN";
};

export type ReportVehicle = {
  state: "MOVING" | "PARKED";
  driverId: string | null;
};

export type ReportMovement = {
  id: string;
  date: string; // YYYY-MM-DD
  time: string;
  from: string;
  to: string;
  vehicles: ReportVehicle[];
  assignments: ReportAssignment[];
};

export type MovementRow = {
  id: string;
  date: string;
  time: string;
  route: string;
  planned: number;
  boarded: number;
  passengers: number;
  absent: number;
  notCheckedIn: number;
  vehiclesMoved: number;
  parked: number;
};

export type MonthlyReport = {
  rows: MovementRow[];
  totals: Omit<MovementRow, "id" | "date" | "time" | "route">;
  movements: number;
  attendancePct: number | null;
  topAbsentees: { personId: string; fullName: string; times: number }[];
};

/**
 * Definitions (from the sample report's notes):
 * - planned: everyone on the movement, drivers included
 * - boarded: drivers and passengers marked boarded
 * - passengers carried: boarded people riding as passengers (drivers of parked vehicles included)
 * - vehicle trips: moving vehicles whose driver checked in; the rest count as parked
 * - attendance: boarded / planned
 */
export function movementRow(m: ReportMovement): MovementRow {
  const a = m.assignments;
  const boardedDrivers = new Set(
    a.filter((x) => x.role === "DRIVER" && x.status === "BOARDED").map((x) => x.personId),
  );
  const vehiclesMoved = m.vehicles.filter(
    (v) => v.state === "MOVING" && v.driverId && boardedDrivers.has(v.driverId),
  ).length;
  return {
    id: m.id,
    date: m.date,
    time: m.time,
    route: `${m.from} → ${m.to}`,
    planned: a.length,
    boarded: a.filter((x) => x.status === "BOARDED").length,
    passengers: a.filter((x) => x.role === "PASSENGER" && x.status === "BOARDED").length,
    absent: a.filter((x) => x.status === "ABSENT").length,
    notCheckedIn: a.filter((x) => x.status === "NOT_CHECKED_IN" || x.status === "PLANNED").length,
    vehiclesMoved,
    parked: m.vehicles.length - vehiclesMoved,
  };
}

export function monthlyReport(movements: ReportMovement[], topN = 10): MonthlyReport {
  const sorted = [...movements].sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
  const rows = sorted.map(movementRow);
  const totals = rows.reduce(
    (t, r) => ({
      planned: t.planned + r.planned,
      boarded: t.boarded + r.boarded,
      passengers: t.passengers + r.passengers,
      absent: t.absent + r.absent,
      notCheckedIn: t.notCheckedIn + r.notCheckedIn,
      vehiclesMoved: t.vehiclesMoved + r.vehiclesMoved,
      parked: t.parked + r.parked,
    }),
    { planned: 0, boarded: 0, passengers: 0, absent: 0, notCheckedIn: 0, vehiclesMoved: 0, parked: 0 },
  );

  const counts = new Map<string, { personId: string; fullName: string; times: number }>();
  for (const m of sorted) {
    for (const x of m.assignments) {
      if (x.status === "ABSENT" || x.status === "NOT_CHECKED_IN" || x.status === "PLANNED") {
        const c = counts.get(x.personId) ?? { personId: x.personId, fullName: x.fullName, times: 0 };
        c.times++;
        counts.set(x.personId, c);
      }
    }
  }
  const topAbsentees = [...counts.values()]
    .sort((x, y) => y.times - x.times || x.fullName.localeCompare(y.fullName))
    .slice(0, topN);

  return {
    rows,
    totals,
    movements: rows.length,
    attendancePct: totals.planned ? Math.round((totals.boarded / totals.planned) * 100) : null,
    topAbsentees,
  };
}
