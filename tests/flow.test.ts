/**
 * End-to-end data flow against a real Postgres (convoy_test):
 * fleet + dated file -> movement with seating -> park/overflow -> check-in sync
 * (including a no-show driver and re-sent ops) -> finish -> report numbers.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import { parsePassengerFile, parseVehicleFile } from "@/lib/validate";
import { boardSummary, moveAssignment, OpError, runAutoAssign, setParked } from "@/server/movementOps";
import { applyOps, loadSnapshot } from "@/server/checkin";
import { movementRow } from "@/lib/report";
import type { Op } from "@/lib/checkin";
import type { CurrentUser } from "@/lib/auth";

const ROOT = path.resolve(__dirname, "../..");
const officer: CurrentUser = { id: "u1", email: "officer@example.test", name: "Officer", role: "OFFICER" };
let n = 0;
const op = (o: object) => ({ opId: `op${++n}`, at: new Date().toISOString(), ...o }) as Op;

async function wipe() {
  await db.$executeRawUnsafe(
    'TRUNCATE "AuditLog","Assignment","MovementVehicle","Movement","PassengerFileRow","PassengerFile","Vehicle","Person","City","Session","User" CASCADE',
  );
}

/** Mirrors createMovement() in src/server/movements.ts without the request/session parts. */
async function makeMovement(fileName: string) {
  const { rows: vrows } = parseVehicleFile(readFileSync(path.join(ROOT, "Vehicles Files/vehicles.csv"), "utf8"));
  for (const r of vrows) {
    await db.person.upsert({ where: { id: r.driverId }, create: { id: r.driverId, fullName: r.driverName }, update: {} });
    await db.vehicle.upsert({
      where: { id: r.vehicleId },
      create: { id: r.vehicleId, make: r.make, plate: r.plate, capacityInclDriver: r.capacityInclDriver, driverId: r.driverId },
      update: {},
    });
  }
  const p = parsePassengerFile(fileName, readFileSync(path.join(ROOT, "Passengers Files", fileName), "utf8"));
  for (const r of p.rows) await db.person.upsert({ where: { id: r.personId }, create: { id: r.personId, fullName: r.fullName, age: r.age }, update: {} });
  const file = await db.passengerFile.create({
    data: { filename: fileName, movementDate: new Date(`${p.date}T00:00:00Z`), rows: { create: p.rows.map((r) => ({ personId: r.personId, fullName: r.fullName, age: r.age })) } },
  });
  const [tyre, beirut] = await Promise.all(["Tyre", "Beirut"].map((name) => db.city.upsert({ where: { name }, create: { name }, update: {} })));
  const vehicles = await db.vehicle.findMany({ include: { driver: true }, orderBy: { id: "asc" } });
  const m = await db.movement.create({ data: { date: file.movementDate, time: "07:00", fromCityId: tyre.id, toCityId: beirut.id, fileId: file.id } });
  for (const [i, v] of vehicles.entries()) {
    const mv = await db.movementVehicle.create({
      data: { movementId: m.id, vehicleId: v.id, make: v.make, plate: v.plate, capacityInclDriver: v.capacityInclDriver, driverId: v.driverId, driverName: v.driver!.fullName, sortOrder: i },
    });
    await db.assignment.create({ data: { movementId: m.id, personId: v.driverId!, fullName: v.driver!.fullName, role: "DRIVER", movementVehicleId: mv.id } });
  }
  await db.assignment.createMany({ data: p.rows.map((r) => ({ movementId: m.id, personId: r.personId, fullName: r.fullName, role: "PASSENGER" as const })) });
  await db.$transaction((tx) => runAutoAssign(tx, m.id, "unseated"));
  return m.id;
}

beforeAll(wipe);
afterAll(async () => {
  await wipe();
  await db.$disconnect();
});

describe("passengers_2026-12-11.csv (45 people, 41 seats)", () => {
  it("is short of 4 seats and leaves 4 people unseated", async () => {
    const id = await makeMovement("passengers_2026-12-11.csv");
    expect(await boardSummary(db, id)).toEqual({ seats: 41, passengers: 45, unseated: 4, shortfall: 4 });
  });
});

describe("passengers_2026-12-14.csv full flow", () => {
  let id: string;

  it("seats everyone (32 people) and fills no vehicle past capacity", async () => {
    id = await makeMovement("passengers_2026-12-14.csv");
    const s = await boardSummary(db, id);
    expect(s).toEqual({ seats: 41, passengers: 32, unseated: 0, shortfall: 0 });
    const mvs = await db.movementVehicle.findMany({ where: { movementId: id }, include: { _count: { select: { assignments: { where: { role: "PASSENGER" } } } } } });
    for (const v of mvs) expect(v._count.assignments).toBeLessThanOrEqual(v.capacityInclDriver - 1);
  });

  it("parking a vehicle unseats its riders and turns its driver into a passenger", async () => {
    const v = await db.movementVehicle.findFirstOrThrow({ where: { movementId: id, vehicleId: "V04" } });
    await db.$transaction((tx) => setParked(tx, id, v.id, true));
    const driver = await db.assignment.findFirstOrThrow({ where: { movementId: id, personId: v.driverId! } });
    expect(driver).toMatchObject({ role: "PASSENGER", movementVehicleId: null });
    const s = await boardSummary(db, id);
    expect(s).toMatchObject({ seats: 36, passengers: 33, shortfall: 0 });
    expect(s.unseated).toBeGreaterThan(0);
    await db.$transaction((tx) => runAutoAssign(tx, id, "unseated"));
    expect((await boardSummary(db, id)).unseated).toBe(0);
  });

  it("refuses a move into a full vehicle", async () => {
    const small = await db.movementVehicle.findFirstOrThrow({ where: { movementId: id, vehicleId: "V05" } }); // 3 seats
    const others = await db.assignment.findMany({ where: { movementId: id, role: "PASSENGER", NOT: { movementVehicleId: small.id } } });
    const inSmall = await db.assignment.count({ where: { movementVehicleId: small.id, role: "PASSENGER" } });
    for (let i = 0; i < 3 - inSmall; i++) await db.$transaction((tx) => moveAssignment(tx, id, others[i].id, small.id));
    await expect(db.$transaction((tx) => moveAssignment(tx, id, others[5].id, small.id))).rejects.toBeInstanceOf(OpError);
  });

  it("check-in: no-show driver, reseating, statuses, re-sent ops, finish", async () => {
    await db.movement.update({ where: { id }, data: { status: "FINALIZED" } });
    const snap = (await loadSnapshot(id))!;
    const v01 = snap.vehicles.find((v) => v.vehicleId === "V01")!;
    const riders = snap.assignments.filter((a) => a.movementVehicleId === v01.id && a.role === "PASSENGER");

    // Driver of V01 doesn't come: vehicle parks, riders need seats.
    let res = await applyOps(officer, id, [op({ op: "driver", movementVehicleId: v01.id, present: false })]);
    expect(res.every((r) => r.ok)).toBe(true);
    let s = (await loadSnapshot(id))!;
    expect(s.movement.status).toBe("BOARDING");
    expect(s.vehicles.find((v) => v.id === v01.id)!.state).toBe("PARKED");

    // Move them to vehicles with room.
    const freeSeats = () => {
      const out: string[] = [];
      for (const v of s.vehicles.filter((x) => x.state === "MOVING")) {
        const free = v.capacityInclDriver - 1 - s.assignments.filter((a) => a.movementVehicleId === v.id && a.role === "PASSENGER" && a.status !== "ABSENT").length;
        for (let i = 0; i < free; i++) out.push(v.id);
      }
      return out;
    };
    const seatsLeft = freeSeats();
    res = await applyOps(officer, id, riders.map((r, i) => op({ op: "move", assignmentId: r.id, movementVehicleId: seatsLeft[i] })));
    expect(res.every((r) => r.ok)).toBe(true);

    // Everyone else: drivers present, passengers boarded, except 2 absent and 1 left unmarked.
    s = (await loadSnapshot(id))!;
    const ops: Op[] = [];
    for (const v of s.vehicles.filter((x) => x.state === "MOVING")) ops.push(op({ op: "driver", movementVehicleId: v.id, present: true }));
    const pax = s.assignments.filter((a) => a.role === "PASSENGER");
    pax.forEach((a, i) => {
      if (i === 0 || i === 1) ops.push(op({ op: "status", assignmentId: a.id, status: "ABSENT" }));
      else if (i !== 2) ops.push(op({ op: "status", assignmentId: a.id, status: "BOARDED" }));
    });
    res = await applyOps(officer, id, ops);
    expect(res.filter((r) => !r.ok)).toEqual([]);
    // The same batch arriving again (lost response on a bad connection) changes nothing.
    res = await applyOps(officer, id, ops);
    expect(res.filter((r) => !r.ok)).toEqual([]);

    const finish = op({ op: "finish" });
    expect((await applyOps(officer, id, [finish]))[0].ok).toBe(true);
    expect((await applyOps(officer, id, [finish]))[0].ok).toBe(true); // resent finish is harmless
    const late = await applyOps(officer, id, [op({ op: "status", assignmentId: pax[2].id, status: "BOARDED" })]);
    expect(late[0]).toMatchObject({ ok: false, message: expect.stringMatching(/finished/) });
    expect((await applyOps(officer, id, [op({ op: "time", field: "arrivedAt", value: new Date().toISOString() })]))[0].ok).toBe(true);

    const m = await db.movement.findUniqueOrThrow({ where: { id }, include: { vehicles: true, assignments: true } });
    expect(m.status).toBe("COMPLETED");
    const row = movementRow({
      id, date: "", time: "", from: "", to: "",
      vehicles: m.vehicles.map((v) => ({ state: v.state, driverId: v.driverId })),
      assignments: m.assignments.map((a) => ({ personId: a.personId, fullName: a.fullName, role: a.role, status: a.status })),
    });
    // 10 drivers + 32 passengers planned. V04 was parked at planning (its driver rode along), V01's driver didn't come.
    expect(row).toMatchObject({ planned: 42, absent: 3, notCheckedIn: 1, vehiclesMoved: 8, parked: 2, boarded: 38, passengers: 30 });

    const rejected = await db.auditLog.count({ where: { action: "checkin.rejected" } });
    expect(rejected).toBe(1);
  });
});
