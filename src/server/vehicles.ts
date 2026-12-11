"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { parseVehicleFile, type Issue, type VehicleRow } from "@/lib/validate";

export type VehicleChange = {
  vehicleId: string;
  kind: "added" | "changed" | "deactivated" | "unchanged" | "reactivated";
  detail: string;
};

export type VehicleUploadState =
  | { step: "idle" }
  | { step: "errors"; filename: string; errors: Issue[] }
  | { step: "preview"; filename: string; text: string; changes: VehicleChange[]; count: number }
  | { step: "done"; message: string };

async function diff(rows: VehicleRow[]): Promise<VehicleChange[]> {
  const existing = await db.vehicle.findMany({ include: { driver: true } });
  const byId = new Map(existing.map((v) => [v.id, v]));
  const changes: VehicleChange[] = [];
  for (const r of rows) {
    const v = byId.get(r.vehicleId);
    if (!v) {
      changes.push({ vehicleId: r.vehicleId, kind: "added", detail: `${r.make} ${r.plate}, ${r.capacityInclDriver} seats, driver ${r.driverName}` });
      continue;
    }
    const parts: string[] = [];
    if (v.make !== r.make) parts.push(`make ${v.make} → ${r.make}`);
    if (v.plate !== r.plate) parts.push(`plate ${v.plate} → ${r.plate}`);
    if (v.capacityInclDriver !== r.capacityInclDriver) parts.push(`capacity ${v.capacityInclDriver} → ${r.capacityInclDriver}`);
    if (v.driverId !== r.driverId) parts.push(`driver ${v.driver?.fullName ?? "none"} → ${r.driverName}`);
    else if (v.driver && v.driver.fullName !== r.driverName) parts.push(`driver name ${v.driver.fullName} → ${r.driverName}`);
    if (!v.active) changes.push({ vehicleId: r.vehicleId, kind: "reactivated", detail: parts.join("; ") || "back in the fleet" });
    else changes.push({ vehicleId: r.vehicleId, kind: parts.length ? "changed" : "unchanged", detail: parts.join("; ") });
  }
  const inFile = new Set(rows.map((r) => r.vehicleId));
  for (const v of existing) {
    if (v.active && !inFile.has(v.id)) changes.push({ vehicleId: v.id, kind: "deactivated", detail: `${v.make} ${v.plate} is not in the file` });
  }
  return changes;
}

/** Step 1: parse and preview. Nothing is saved. */
export async function previewVehicleFile(_prev: VehicleUploadState, form: FormData): Promise<VehicleUploadState> {
  await requireAdmin();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { step: "errors", filename: "", errors: [{ line: null, message: "Choose a CSV file." }] };
  if (file.size > 1_000_000) return { step: "errors", filename: file.name, errors: [{ line: null, message: "File is larger than 1 MB." }] };
  const text = await file.text();
  const { rows, errors } = parseVehicleFile(text);
  if (errors.length) return { step: "errors", filename: file.name, errors };

  // Plates must not clash with vehicles that are not in this file.
  const others = await db.vehicle.findMany({ where: { id: { notIn: rows.map((r) => r.vehicleId) } } });
  const plateErrors: Issue[] = [];
  for (const r of rows) {
    const clash = others.find((o) => o.plate.toUpperCase() === r.plate.toUpperCase());
    if (clash) plateErrors.push({ line: null, message: `Plate ${r.plate} on ${r.vehicleId} already belongs to vehicle ${clash.id}.` });
  }
  if (plateErrors.length) return { step: "errors", filename: file.name, errors: plateErrors };

  return { step: "preview", filename: file.name, text, changes: await diff(rows), count: rows.length };
}

/** Step 2: apply. Re-validates the same text. */
export async function applyVehicleFile(_prev: VehicleUploadState, form: FormData): Promise<VehicleUploadState> {
  const user = await requireAdmin();
  const text = String(form.get("text") ?? "");
  const filename = String(form.get("filename") ?? "vehicles.csv");
  const { rows, errors } = parseVehicleFile(text);
  if (errors.length) return { step: "errors", filename, errors };
  const changes = await diff(rows);

  await db.$transaction(async (tx) => {
    for (const r of rows) {
      await tx.person.upsert({
        where: { id: r.driverId },
        create: { id: r.driverId, fullName: r.driverName },
        update: { fullName: r.driverName },
      });
    }
    // Free plates first so swaps between vehicles don't hit the unique constraint.
    for (const r of rows) {
      await tx.vehicle.updateMany({ where: { id: r.vehicleId }, data: { plate: `__tmp_${r.vehicleId}` } });
    }
    for (const r of rows) {
      const data = { make: r.make, plate: r.plate, capacityInclDriver: r.capacityInclDriver, driverId: r.driverId, active: true };
      await tx.vehicle.upsert({ where: { id: r.vehicleId }, create: { id: r.vehicleId, ...data }, update: data });
    }
    await tx.vehicle.updateMany({ where: { id: { notIn: rows.map((r) => r.vehicleId) } }, data: { active: false } });
    await audit(user, "vehicles.upload", "Vehicle", null, {
      filename,
      changes: changes.filter((c) => c.kind !== "unchanged"),
    }, tx);
  });

  revalidatePath("/vehicles");
  const n = (k: VehicleChange["kind"]) => changes.filter((c) => c.kind === k).length;
  return {
    step: "done",
    message: `Fleet updated from ${filename}: ${n("added")} added, ${n("changed")} changed, ${n("reactivated")} reactivated, ${n("deactivated")} deactivated.`,
  };
}

export async function setVehicleActive(form: FormData) {
  const user = await requireAdmin();
  const id = String(form.get("id"));
  const active = form.get("active") === "true";
  await db.vehicle.update({ where: { id }, data: { active } });
  await audit(user, active ? "vehicle.activate" : "vehicle.deactivate", "Vehicle", id);
  revalidatePath("/vehicles");
}

export async function updateVehicle(_prev: string | null, form: FormData): Promise<string | null> {
  const user = await requireAdmin();
  const id = String(form.get("id"));
  const make = String(form.get("make") ?? "").trim();
  const plate = String(form.get("plate") ?? "").trim();
  const cap = Number(form.get("capacity"));
  const driverId = String(form.get("driverId") ?? "").trim();
  const driverName = String(form.get("driverName") ?? "").trim();
  if (!make || !plate || !driverId || !driverName) return "All fields are required.";
  if (!Number.isInteger(cap) || cap < 2 || cap > 60) return "Capacity must be a whole number from 2 to 60.";
  const plateClash = await db.vehicle.findFirst({ where: { plate: { equals: plate, mode: "insensitive" }, id: { not: id } } });
  if (plateClash) return `Plate ${plate} already belongs to ${plateClash.id}.`;
  const driverClash = await db.vehicle.findFirst({ where: { driverId, id: { not: id }, active: true } });
  if (driverClash) return `${driverId} already drives ${driverClash.id}.`;
  await db.$transaction(async (tx) => {
    await tx.person.upsert({ where: { id: driverId }, create: { id: driverId, fullName: driverName }, update: { fullName: driverName } });
    await tx.vehicle.update({ where: { id }, data: { make, plate, capacityInclDriver: cap, driverId } });
    await audit(user, "vehicle.edit", "Vehicle", id, { make, plate, capacity: cap, driverId, driverName }, tx);
  });
  revalidatePath("/vehicles");
  return "Saved.";
}
