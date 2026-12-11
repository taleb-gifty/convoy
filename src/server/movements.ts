"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { Prisma } from "@/generated/prisma/client";
import { boardSummary, moveAssignment, OpError, runAutoAssign, setParked } from "./movementOps";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type ActionResult = { ok: boolean; message: string };

export async function createMovement(_prev: string | null, form: FormData): Promise<string | null> {
  const user = await requireAdmin();
  const fileId = String(form.get("fileId") ?? "");
  const time = String(form.get("time") ?? "");
  const fromCityId = String(form.get("fromCityId") ?? "");
  const toCityId = String(form.get("toCityId") ?? "");

  const file = await db.passengerFile.findUnique({ where: { id: fileId }, include: { rows: true } });
  if (!file) return "Choose a passenger file.";
  if (!TIME_RE.test(time)) return "Enter a time as HH:MM.";
  if (!fromCityId || !toCityId) return "Choose both cities.";
  if (fromCityId === toCityId) return "The two cities must be different.";

  const vehicles = await db.vehicle.findMany({ where: { active: true }, include: { driver: true }, orderBy: { id: "asc" } });
  if (vehicles.length === 0) return "There are no active vehicles. Upload the vehicle file first.";
  const driverIds = new Set(vehicles.map((v) => v.driverId).filter(Boolean) as string[]);
  const passengers = file.rows.filter((r) => !driverIds.has(r.personId));

  const movement = await db.$transaction(async (tx) => {
    const m = await tx.movement.create({ data: { date: file.movementDate, time, fromCityId, toCityId, fileId } });
    for (const [i, v] of vehicles.entries()) {
      const mv = await tx.movementVehicle.create({
        data: {
          movementId: m.id,
          vehicleId: v.id,
          make: v.make,
          plate: v.plate,
          capacityInclDriver: v.capacityInclDriver,
          driverId: v.driverId,
          driverName: v.driver?.fullName ?? null,
          sortOrder: i,
        },
      });
      if (v.driver) {
        await tx.assignment.create({
          data: { movementId: m.id, personId: v.driver.id, fullName: v.driver.fullName, role: "DRIVER", movementVehicleId: mv.id },
        });
      }
    }
    await tx.assignment.createMany({
      data: passengers.map((p) => ({ movementId: m.id, personId: p.personId, fullName: p.fullName, role: "PASSENGER" as const })),
    });
    await runAutoAssign(tx, m.id, "unseated");
    await audit(user, "movement.create", "Movement", m.id, { fileId, filename: file.filename, time, fromCityId, toCityId }, tx);
    return m;
  });

  revalidatePath("/movements");
  redirect(`/movements/${movement.id}`);
}

async function editable(movementId: string) {
  const m = await db.movement.findUnique({ where: { id: movementId } });
  if (!m) throw new OpError("Movement not found.");
  if (m.status !== "DRAFT") throw new OpError("Reopen the movement as a draft to change seating.");
  return m;
}

async function run(
  movementId: string,
  action: string,
  details: Prisma.InputJsonValue,
  fn: (tx: Prisma.TransactionClient) => Promise<unknown>,
  describe?: (result: unknown) => string,
): Promise<ActionResult> {
  const user = await requireAdmin();
  let message = "";
  try {
    await editable(movementId);
    await db.$transaction(async (tx) => {
      const result = await fn(tx);
      if (describe) message = describe(result);
      await audit(user, action, "Movement", movementId, details, tx);
    });
  } catch (e) {
    if (e instanceof OpError) return { ok: false, message: e.message };
    throw e;
  }
  revalidatePath(`/movements/${movementId}`);
  return { ok: true, message };
}

export async function moveAction(movementId: string, assignmentId: string, movementVehicleId: string | null) {
  return run(movementId, "seating.move", { assignmentId, movementVehicleId }, (tx) => moveAssignment(tx, movementId, assignmentId, movementVehicleId));
}

export async function parkAction(movementId: string, movementVehicleId: string, parked: boolean) {
  return run(movementId, parked ? "seating.park" : "seating.unpark", { movementVehicleId }, (tx) => setParked(tx, movementId, movementVehicleId, parked));
}

export async function autoAssignAction(movementId: string, mode: "all" | "unseated") {
  return run(movementId, "seating.auto", { mode }, (tx) => runAutoAssign(tx, movementId, mode), (r) => {
    const { placed, unplaced, changed } = r as Awaited<ReturnType<typeof runAutoAssign>>;
    const left = unplaced ? ` ${unplaced} still without a seat.` : "";
    return mode === "all"
      ? `Reseated everyone: ${changed} ${changed === 1 ? "person" : "people"} changed vehicle.${left}`
      : `Seated ${placed} ${placed === 1 ? "person" : "people"}.${left}`;
  });
}

export async function removePassengerAction(movementId: string, assignmentId: string) {
  return run(movementId, "seating.remove", { assignmentId }, async (tx) => {
    const a = await tx.assignment.findUnique({ where: { id: assignmentId } });
    if (!a || a.movementId !== movementId) throw new OpError("Passenger not found.");
    const isDriver = await tx.movementVehicle.count({ where: { movementId, driverId: a.personId } });
    if (isDriver) throw new OpError("Drivers can't be removed. Park their vehicle instead.");
    await tx.assignment.delete({ where: { id: a.id } });
  });
}

export async function addPassengerAction(movementId: string, personId: string) {
  return run(movementId, "seating.add", { personId }, async (tx) => {
    const p = await tx.person.findUnique({ where: { id: personId.trim() } });
    if (!p) throw new OpError(`No person with ID ${personId}.`);
    const exists = await tx.assignment.count({ where: { movementId, personId: p.id } });
    if (exists) throw new OpError(`${p.id} is already on this movement.`);
    await tx.assignment.create({ data: { movementId, personId: p.id, fullName: p.fullName, role: "PASSENGER" } });
    await runAutoAssign(tx, movementId, "unseated");
  });
}

export async function finalizeAction(movementId: string): Promise<ActionResult> {
  const user = await requireAdmin();
  try {
    await editable(movementId);
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
  const s = await boardSummary(db, movementId);
  if (s.shortfall > 0) return { ok: false, message: `Short of ${s.shortfall} seat(s). Unpark a vehicle or remove passengers.` };
  if (s.unseated > 0) return { ok: false, message: `${s.unseated} passenger(s) have no seat yet.` };
  await db.movement.update({ where: { id: movementId }, data: { status: "FINALIZED", finalizedAt: new Date() } });
  await audit(user, "movement.finalize", "Movement", movementId);
  revalidatePath(`/movements/${movementId}`);
  revalidatePath("/movements");
  return { ok: true, message: "Finalized. The boarding officer can now see it." };
}

export async function reopenAction(movementId: string): Promise<ActionResult> {
  const user = await requireAdmin();
  const m = await db.movement.findUnique({ where: { id: movementId } });
  if (!m) return { ok: false, message: "Movement not found." };
  if (m.status !== "FINALIZED") return { ok: false, message: "Only a finalized movement that hasn't started boarding can be reopened." };
  await db.movement.update({ where: { id: movementId }, data: { status: "DRAFT", finalizedAt: null } });
  await audit(user, "movement.reopen", "Movement", movementId);
  revalidatePath(`/movements/${movementId}`);
  return { ok: true, message: "Reopened as a draft." };
}

export async function deleteMovementAction(form: FormData) {
  const user = await requireAdmin();
  const id = String(form.get("id"));
  const m = await db.movement.findUnique({ where: { id } });
  if (!m || (m.status !== "DRAFT" && m.status !== "FINALIZED")) return;
  await db.movement.delete({ where: { id } });
  await audit(user, "movement.delete", "Movement", id, { date: m.date.toISOString().slice(0, 10), time: m.time });
  revalidatePath("/movements");
  redirect("/movements");
}

export async function updateMovementDetails(_prev: string | null, form: FormData): Promise<string | null> {
  const user = await requireAdmin();
  const id = String(form.get("id"));
  const time = String(form.get("time") ?? "");
  const fromCityId = String(form.get("fromCityId") ?? "");
  const toCityId = String(form.get("toCityId") ?? "");
  const m = await db.movement.findUnique({ where: { id } });
  if (!m) return "Movement not found.";
  if (m.status === "COMPLETED") return "A completed movement can't be changed.";
  if (!TIME_RE.test(time)) return "Enter a time as HH:MM.";
  if (fromCityId === toCityId) return "The two cities must be different.";
  await db.movement.update({ where: { id }, data: { time, fromCityId, toCityId } });
  await audit(user, "movement.edit", "Movement", id, { time, fromCityId, toCityId });
  revalidatePath(`/movements/${id}`);
  return "Saved.";
}
