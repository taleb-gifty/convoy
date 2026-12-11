import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { autoAssign, shuffled, seatsOf } from "@/lib/seating";

type Tx = Prisma.TransactionClient;

export class OpError extends Error {}

export async function seatedCount(tx: Tx, movementVehicleId: string) {
  return tx.assignment.count({
    where: { movementVehicleId, role: "PASSENGER", status: { not: "ABSENT" } },
  });
}

/** Seat a passenger in a vehicle (or unseat with null). Checks the vehicle is moving and has room. */
export async function moveAssignment(tx: Tx, movementId: string, assignmentId: string, movementVehicleId: string | null) {
  const a = await tx.assignment.findUnique({ where: { id: assignmentId } });
  if (!a || a.movementId !== movementId) throw new OpError("Passenger not found in this movement.");
  if (a.role !== "PASSENGER") throw new OpError("Drivers stay with their vehicle. Park the vehicle to free its driver.");
  if (a.movementVehicleId === movementVehicleId) return;
  if (movementVehicleId) {
    const mv = await tx.movementVehicle.findUnique({ where: { id: movementVehicleId } });
    if (!mv || mv.movementId !== movementId) throw new OpError("Vehicle not found in this movement.");
    if (mv.state === "PARKED") throw new OpError(`${mv.vehicleId} is parked.`);
    if ((await seatedCount(tx, mv.id)) >= seatsOf(mv)) throw new OpError(`${mv.vehicleId} is full.`);
  }
  await tx.assignment.update({ where: { id: a.id }, data: { movementVehicleId } });
}

/**
 * Park: its passengers lose their seats and its driver becomes a passenger needing a seat.
 * Unpark: the driver goes back to driving it.
 * During check-in, parking because the driver didn't come marks the driver absent.
 */
export async function setParked(
  tx: Tx,
  movementId: string,
  movementVehicleId: string,
  parked: boolean,
  opts: { driverAbsent?: boolean } = {},
) {
  const mv = await tx.movementVehicle.findUnique({ where: { id: movementVehicleId } });
  if (!mv || mv.movementId !== movementId) throw new OpError("Vehicle not found in this movement.");
  if (parked) {
    await tx.movementVehicle.update({ where: { id: mv.id }, data: { state: "PARKED" } });
    await tx.assignment.updateMany({ where: { movementVehicleId: mv.id, role: "PASSENGER" }, data: { movementVehicleId: null } });
    if (mv.driverId) {
      await tx.assignment.updateMany({
        where: { movementId, personId: mv.driverId },
        data: opts.driverAbsent
          ? { role: "DRIVER", movementVehicleId: mv.id, status: "ABSENT", checkedAt: new Date() }
          : { role: "PASSENGER", movementVehicleId: null },
      });
    }
  } else {
    await tx.movementVehicle.update({ where: { id: mv.id }, data: { state: "MOVING" } });
    if (mv.driverId) {
      await tx.assignment.updateMany({
        where: { movementId, personId: mv.driverId },
        data: { role: "DRIVER", movementVehicleId: mv.id, ...(opts.driverAbsent === false ? { status: "BOARDED", checkedAt: new Date() } : {}) },
      });
    }
  }
}

/** mode "all" reseats every passenger; "unseated" only fills in people without a seat. Absent people are left out. */
export async function runAutoAssign(tx: Tx, movementId: string, mode: "all" | "unseated") {
  const before = new Map<string, string | null>();
  if (mode === "all") {
    const current = await tx.assignment.findMany({ where: { movementId, role: "PASSENGER" }, select: { id: true, movementVehicleId: true } });
    for (const a of current) before.set(a.id, a.movementVehicleId);
    await tx.assignment.updateMany({ where: { movementId, role: "PASSENGER" }, data: { movementVehicleId: null } });
  }
  const vehicles = await tx.movementVehicle.findMany({ where: { movementId }, orderBy: { sortOrder: "asc" } });
  const loads = await Promise.all(vehicles.map((v) => seatedCount(tx, v.id)));
  const waiting = await tx.assignment.findMany({
    where: { movementId, role: "PASSENGER", movementVehicleId: null, status: { not: "ABSENT" } },
    orderBy: { personId: "asc" },
  });
  const { placed, unplaced } = autoAssign(
    vehicles.map((v, i) => ({ id: v.id, capacityInclDriver: v.capacityInclDriver, parked: v.state === "PARKED", sortOrder: v.sortOrder, load: loads[i] })),
    // "all" shuffles so a reseat actually gives a new layout; "unseated" stays predictable.
    mode === "all" ? shuffled(waiting.map((w) => w.id)) : waiting.map((w) => w.id),
  );
  for (const [assignmentId, mvId] of placed) {
    await tx.assignment.update({ where: { id: assignmentId }, data: { movementVehicleId: mvId } });
  }
  const changed = mode === "all" ? [...before].filter(([id, mv]) => (placed.get(id) ?? null) !== mv).length : placed.size;
  return { placed: placed.size, unplaced: unplaced.length, changed };
}

export async function boardSummary(tx: Tx, movementId: string) {
  const vehicles = await tx.movementVehicle.findMany({ where: { movementId } });
  const seats = vehicles.filter((v) => v.state === "MOVING").reduce((s, v) => s + seatsOf(v), 0);
  const passengers = await tx.assignment.count({ where: { movementId, role: "PASSENGER", status: { not: "ABSENT" } } });
  const unseated = await tx.assignment.count({ where: { movementId, role: "PASSENGER", movementVehicleId: null, status: { not: "ABSENT" } } });
  return { seats, passengers, unseated, shortfall: Math.max(0, passengers - seats) };
}
