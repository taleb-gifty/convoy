import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseCsv, toCsv } from "@/lib/csv";
import { dateFromFilename, parsePassengerFile, parseVehicleFile } from "@/lib/validate";
import { autoAssign, capacitySummary } from "@/lib/seating";
import { monthlyReport, type ReportMovement } from "@/lib/report";
import { applyLocal, needSeat, suggestVehicle, type Snapshot } from "@/lib/checkin";

const SAMPLES = path.resolve(__dirname, "../..");
const sample = (f: string) => readFileSync(path.join(SAMPLES, f), "utf8");

describe("csv", () => {
  it("handles quotes, CRLF, BOM and blank lines", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","he said ""hi"""\r\n\r\n')).toEqual([["a", "b"], ["x, y", 'he said "hi"']]);
  });
  it("round-trips", () => {
    const rows = [["a", 'b"c', "d,e"], ["1", "", "x"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
});

describe("vehicle file", () => {
  it("accepts the sample vehicles.csv", () => {
    const { rows, errors } = parseVehicleFile(sample("Vehicles Files/vehicles.csv"));
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(10);
    expect(rows.reduce((s, r) => s + r.capacityInclDriver, 0)).toBe(51);
  });
  it("rejects wrong headers, duplicates and bad capacity", () => {
    expect(parseVehicleFile("id,make\nV1,Kia").errors[0].message).toMatch(/Header must be/);
    const bad = [
      "vehicle_id,make,capacity_incl_driver,plate,driver_employee_id,driver_name",
      "V01,Kia,5,B 1,E1,A",
      "V01,Kia,1,B 1,E1,A",
    ].join("\n");
    const msgs = parseVehicleFile(bad).errors.map((e) => e.message).join(" | ");
    expect(msgs).toMatch(/capacity_incl_driver/);
    expect(msgs).toMatch(/Duplicate vehicle_id/);
    expect(msgs).toMatch(/Duplicate plate/);
    expect(msgs).toMatch(/Duplicate driver/);
  });
});

describe("passenger file", () => {
  it("reads the date from the filename", () => {
    expect(dateFromFilename("employees_2026-12-14.csv")).toBe("2026-12-14");
    expect(dateFromFilename("x_2026-02-30.csv")).toBeNull();
    expect(dateFromFilename("passengers.csv")).toBeNull();
  });
  it.each([
    ["passengers_2026-12-11.csv", 45],
    ["passengers_2026-12-14.csv", 32],
    ["passengers_2026-12-16.csv", 33],
    ["passengers_2026-12-18.csv", 31],
  ])("accepts %s", (name, count) => {
    const r = parsePassengerFile(name, sample(`Passengers Files/${name}`));
    expect(r.errors).toEqual([]);
    expect(r.date).toBe(name.slice(11, 21));
    expect(r.rows).toHaveLength(count);
  });
  it("rejects the old employees.csv header", () => {
    const r = parsePassengerFile("employees_2026-12-01.csv", "employee_id,full_name,age\nE001,Karim Haddad,34");
    expect(r.errors[0].message).toMatch(/passenger_id,full_name,age/);
  });
  it("flags missing date and duplicate IDs", () => {
    const r = parsePassengerFile("list.csv", "passenger_id,full_name,age\nP1,A,30\nP1,B,x");
    const msgs = r.errors.map((e) => e.message).join(" | ");
    expect(msgs).toMatch(/filename must end/);
    expect(msgs).toMatch(/Duplicate passenger_id/);
    expect(msgs).toMatch(/age must be/);
  });
});

describe("seating", () => {
  const fleet = [5, 5, 5, 6, 4, 6, 5, 6, 4, 5].map((c, i) => ({ id: `V${i}`, capacityInclDriver: c, parked: false, sortOrder: i, load: 0 }));
  it("spreads passengers evenly and never overfills", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `P${i}`);
    const { placed, unplaced } = autoAssign(fleet, ids);
    expect(unplaced).toEqual([]);
    const loads = new Map<string, number>();
    for (const v of placed.values()) loads.set(v, (loads.get(v) ?? 0) + 1);
    for (const v of fleet) {
      const load = loads.get(v.id) ?? 0;
      expect(load).toBeLessThanOrEqual(v.capacityInclDriver - 1);
      expect(load / (v.capacityInclDriver - 1)).toBeGreaterThanOrEqual(0.6); // nobody left nearly empty
    }
  });
  it("reports who doesn't fit (45 passengers, 41 seats)", () => {
    const ids = Array.from({ length: 45 }, (_, i) => `P${i}`);
    const { placed, unplaced } = autoAssign(fleet, ids);
    expect(placed.size).toBe(41);
    expect(unplaced).toHaveLength(4);
    const s = capacitySummary(fleet.map((v) => ({ ...v, hasDriver: true })), 45);
    expect(s).toEqual({ seats: 41, needed: 45, shortfall: 4 });
  });
  it("skips parked vehicles and counts their drivers as passengers", () => {
    const f = fleet.map((v, i) => ({ ...v, parked: i === 0 }));
    const { placed } = autoAssign(f, ["A", "B"]);
    expect([...placed.values()]).not.toContain("V0");
    expect(capacitySummary(f.map((v) => ({ ...v, hasDriver: true })), 30)).toEqual({ seats: 37, needed: 31, shortfall: 0 });
  });
});

/** Rebuilds the movements behind SAMPLE_2026-12_monthly_report.pdf and checks every total matches. */
describe("monthly report matches the sample PDF", () => {
  // [date, boarded passengers, absent, not checked in, parked vehicles]
  // 10 vehicles, 10 drivers, 30 passengers planned. A parked vehicle's driver rides as a passenger.
  const days: [string, number, number, number][] = [
    ["2026-12-02", 1, 0, 0], ["2026-12-04", 0, 0, 0], ["2026-12-07", 0, 0, 1], ["2026-12-09", 2, 1, 1],
    ["2026-12-11", 0, 0, 0], ["2026-12-14", 3, 0, 0], ["2026-12-16", 0, 0, 0], ["2026-12-18", 1, 0, 0],
    ["2026-12-21", 4, 0, 1], ["2026-12-23", 2, 0, 0], ["2026-12-25", 2, 1, 0], ["2026-12-28", 1, 0, 0],
    ["2026-12-30", 0, 0, 0],
  ];
  const movements: ReportMovement[] = days.map(([date, absent, notChecked, parked], k) => {
    const vehicles = Array.from({ length: 10 }, (_, i) => ({ state: (i < parked ? "PARKED" : "MOVING") as "PARKED" | "MOVING", driverId: `E${i}` }));
    const assignments: ReportMovement["assignments"] = [];
    for (let i = 0; i < 10; i++) {
      const rides = i < parked; // driver of a parked vehicle rides along
      assignments.push({ personId: `E${i}`, fullName: `Driver ${i}`, role: rides ? "PASSENGER" : "DRIVER", status: "BOARDED" });
    }
    for (let i = 0; i < 30; i++) {
      const status = i < absent ? "ABSENT" : i < absent + notChecked ? "NOT_CHECKED_IN" : "BOARDED";
      assignments.push({ personId: `P${(i + k) % 30}`, fullName: `P ${(i + k) % 30}`, role: "PASSENGER", status });
    }
    return { id: date, date, time: "07:00", from: "Tyre", to: "Beirut", vehicles, assignments };
  });

  it("matches headline numbers and the per-movement table", () => {
    const r = monthlyReport(movements);
    expect(r.movements).toBe(13);
    expect(r.totals.vehiclesMoved).toBe(127);
    expect(r.totals.passengers).toBe(375);
    expect(r.totals.absent).toBe(16);
    expect(r.attendancePct).toBe(97);
    expect(r.totals).toMatchObject({ planned: 520, boarded: 502, notCheckedIn: 2, parked: 3 });
    expect(r.rows.find((x) => x.date === "2026-12-07")).toMatchObject({ planned: 40, boarded: 40, passengers: 31, vehiclesMoved: 9, parked: 1 });
    expect(r.rows.find((x) => x.date === "2026-12-09")).toMatchObject({ boarded: 37, passengers: 28, absent: 2, notCheckedIn: 1, vehiclesMoved: 9 });
    expect(r.rows.find((x) => x.date === "2026-12-21")).toMatchObject({ boarded: 36, passengers: 27, absent: 4, vehiclesMoved: 9, parked: 1 });
  });
});

describe("offline check-in ops", () => {
  const base = (): Snapshot => ({
    movement: { id: "m", date: "2026-12-14", time: "07:00", from: "Tyre", to: "Beirut", status: "FINALIZED", departedAt: null, arrivedAt: null },
    vehicles: [
      { id: "a", vehicleId: "V01", make: "Kia", plate: "1", capacityInclDriver: 3, driverId: "E1", driverName: "D1", state: "MOVING" },
      { id: "b", vehicleId: "V02", make: "Kia", plate: "2", capacityInclDriver: 4, driverId: "E2", driverName: "D2", state: "MOVING" },
    ],
    assignments: [
      { id: "d1", personId: "E1", fullName: "D1", role: "DRIVER", movementVehicleId: "a", status: "PLANNED" },
      { id: "d2", personId: "E2", fullName: "D2", role: "DRIVER", movementVehicleId: "b", status: "PLANNED" },
      { id: "p1", personId: "P1", fullName: "P1", role: "PASSENGER", movementVehicleId: "a", status: "PLANNED" },
      { id: "p2", personId: "P2", fullName: "P2", role: "PASSENGER", movementVehicleId: "a", status: "PLANNED" },
      { id: "p3", personId: "P3", fullName: "P3", role: "PASSENGER", movementVehicleId: "b", status: "PLANNED" },
    ],
    fetchedAt: "",
  });
  const op = <T extends object>(o: T) => ({ opId: Math.random().toString(), at: new Date().toISOString(), ...o });

  it("absent driver parks the vehicle and frees its passengers", () => {
    const s = base();
    expect(applyLocal(s, op({ op: "driver", movementVehicleId: "a", present: false }))).toBeNull();
    expect(s.movement.status).toBe("BOARDING");
    expect(s.vehicles[0].state).toBe("PARKED");
    expect(needSeat(s).map((a) => a.id).sort()).toEqual(["p1", "p2"]);
    expect(suggestVehicle(s)).toBe("b");
    expect(applyLocal(s, op({ op: "move", assignmentId: "p1", movementVehicleId: "b" }))).toBeNull();
    expect(applyLocal(s, op({ op: "move", assignmentId: "p2", movementVehicleId: "b" }))).toBeNull();
    // V02 has 3 passenger seats, now full
    expect(applyLocal(s, op({ op: "move", assignmentId: "p2", movementVehicleId: "a" }))).toMatch(/parked/);
  });

  it("refuses moves into a full vehicle and locks after finish", () => {
    const s = base();
    expect(applyLocal(s, op({ op: "move", assignmentId: "p3", movementVehicleId: "a" }))).toMatch(/full/);
    applyLocal(s, op({ op: "status", assignmentId: "p1", status: "BOARDED" }));
    applyLocal(s, op({ op: "finish" }));
    expect(s.movement.status).toBe("COMPLETED");
    expect(s.assignments.find((a) => a.id === "p2")!.status).toBe("NOT_CHECKED_IN");
    expect(applyLocal(s, op({ op: "status", assignmentId: "p2", status: "BOARDED" }))).toMatch(/finished/);
    expect(applyLocal(s, op({ op: "time", field: "arrivedAt", value: "2026-12-14T07:00:00Z" }))).toBeNull();
  });
});

describe("shuffled", () => {
  it("keeps every item and changes the order", async () => {
    const { shuffled } = await import("@/lib/seating");
    const ids = Array.from({ length: 30 }, (_, i) => `P${i}`);
    const out = shuffled(ids);
    expect([...out].sort()).toEqual([...ids].sort());
    expect(out).not.toEqual(ids);
    expect(ids[0]).toBe("P0"); // input untouched
  });
});
