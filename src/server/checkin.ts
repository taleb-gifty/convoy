import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth";
import { ymd } from "@/lib/format";
import type { Op, Snapshot } from "@/lib/checkin";
import { moveAssignment, OpError, setParked } from "./movementOps";

export async function loadSnapshot(movementId: string): Promise<Snapshot | null> {
  const m = await db.movement.findUnique({
    where: { id: movementId },
    include: {
      fromCity: true,
      toCity: true,
      vehicles: { orderBy: { sortOrder: "asc" } },
      assignments: { orderBy: { fullName: "asc" } },
    },
  });
  if (!m) return null;
  return {
    movement: {
      id: m.id,
      date: ymd(m.date),
      time: m.time,
      from: m.fromCity.name,
      to: m.toCity.name,
      status: m.status,
      departedAt: m.departedAt?.toISOString() ?? null,
      arrivedAt: m.arrivedAt?.toISOString() ?? null,
    },
    vehicles: m.vehicles.map((v) => ({
      id: v.id,
      vehicleId: v.vehicleId,
      make: v.make,
      plate: v.plate,
      capacityInclDriver: v.capacityInclDriver,
      driverId: v.driverId,
      driverName: v.driverName,
      state: v.state,
    })),
    assignments: m.assignments.map((a) => ({
      id: a.id,
      personId: a.personId,
      fullName: a.fullName,
      role: a.role,
      movementVehicleId: a.movementVehicleId,
      status: a.status,
    })),
    fetchedAt: new Date().toISOString(),
  };
}

export type OpResult = { opId: string; ok: boolean; message?: string };

/**
 * Applies queued ops from the officer's device in order. The officer's on-the-day
 * values win over earlier server values; ops that can't apply (e.g. a full vehicle)
 * are reported back and logged.
 */
export async function applyOps(user: CurrentUser, movementId: string, ops: Op[]): Promise<OpResult[]> {
  const results: OpResult[] = [];
  for (const op of ops) {
    try {
      await db.$transaction(async (tx) => {
        const m = await tx.movement.findUnique({ where: { id: movementId } });
        if (!m) throw new OpError("Movement not found.");
        if (m.status === "DRAFT") throw new OpError("This movement is not finalized.");
        if (m.status === "COMPLETED" && op.op === "finish") return; // a resent finish is harmless
        if (m.status === "COMPLETED" && op.op !== "time") throw new OpError("Check-in is already finished.");
        if (op.op !== "time" && m.status === "FINALIZED") {
          await tx.movement.update({ where: { id: m.id }, data: { status: "BOARDING" } });
        }
        const at = new Date(op.at);
        switch (op.op) {
          case "status": {
            const a = await tx.assignment.findUnique({ where: { id: op.assignmentId } });
            if (!a || a.movementId !== movementId) throw new OpError("Person not on this movement.");
            await tx.assignment.update({
              where: { id: a.id },
              data: { status: op.status, checkedAt: op.status === "PLANNED" ? null : at },
            });
            break;
          }
          case "driver":
            await setParked(tx, movementId, op.movementVehicleId, !op.present, { driverAbsent: !op.present });
            break;
          case "move":
            await moveAssignment(tx, movementId, op.assignmentId, op.movementVehicleId);
            break;
          case "time":
            await tx.movement.update({ where: { id: movementId }, data: { [op.field]: op.value ? new Date(op.value) : null } });
            break;
          case "finish":
            await tx.assignment.updateMany({ where: { movementId, status: "PLANNED" }, data: { status: "NOT_CHECKED_IN" } });
            await tx.movement.update({ where: { id: movementId }, data: { status: "COMPLETED", onboardedAt: at } });
            break;
        }
        await audit(user, `checkin.${op.op}`, "Movement", movementId, { ...op }, tx);
      });
      results.push({ opId: op.opId, ok: true });
    } catch (e) {
      const message = e instanceof OpError ? e.message : "Server error";
      if (!(e instanceof OpError)) console.error("checkin op failed", op, e);
      await audit(user, "checkin.rejected", "Movement", movementId, { ...op, reason: message });
      results.push({ opId: op.opId, ok: false, message });
    }
  }
  return results;
}
