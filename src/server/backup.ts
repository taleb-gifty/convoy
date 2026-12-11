import "server-only";
import { gzipSync } from "node:zlib";
import { db } from "@/lib/db";

/** Full data dump as gzipped JSON. Password hashes and sessions are left out. */
export async function buildBackup(): Promise<{ filename: string; data: Buffer }> {
  const [users, cities, people, vehicles, files, fileRows, movements, movementVehicles, assignments, auditLog] = await Promise.all([
    db.user.findMany({ select: { id: true, email: true, name: true, role: true, active: true, createdAt: true } }),
    db.city.findMany(),
    db.person.findMany(),
    db.vehicle.findMany(),
    db.passengerFile.findMany(),
    db.passengerFileRow.findMany(),
    db.movement.findMany(),
    db.movementVehicle.findMany(),
    db.assignment.findMany(),
    db.auditLog.findMany(),
  ]);
  const payload = {
    format: "convoy-backup-1",
    createdAt: new Date().toISOString(),
    tables: { users, cities, people, vehicles, files, fileRows, movements, movementVehicles, assignments, auditLog },
  };
  const stamp = payload.createdAt.slice(0, 19).replace(/[:T]/g, "-");
  return { filename: `convoy-backup-${stamp}.json.gz`, data: gzipSync(JSON.stringify(payload)) };
}

/** Netlify Blobs is only available when running on Netlify (or `netlify dev`). */
export async function blobStore() {
  try {
    const { getStore } = await import("@netlify/blobs");
    return getStore("backups");
  } catch {
    return null;
  }
}
