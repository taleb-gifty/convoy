"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { dateFromYmd } from "@/lib/format";
import { parsePassengerFile, type Issue, type PassengerRow } from "@/lib/validate";

export type PassengerUploadState =
  | { step: "idle" }
  | { step: "errors"; filename: string; errors: Issue[] }
  | {
      step: "preview";
      filename: string;
      text: string;
      date: string;
      count: number;
      warnings: Issue[];
      skipped: string[];
      newPeople: number;
      sameDateFiles: number;
    };

type Checked = { rows: PassengerRow[]; warnings: Issue[]; skipped: string[]; newPeople: number };

/** Cross-checks against stored people and the fleet's drivers. */
async function crossCheck(rows: PassengerRow[]): Promise<Checked> {
  const ids = rows.map((r) => r.personId);
  const people = await db.person.findMany({ where: { id: { in: ids } } });
  const known = new Map(people.map((p) => [p.id, p]));
  const drivers = await db.vehicle.findMany({ where: { active: true, driverId: { in: ids } } });
  const driverOf = new Map(drivers.map((v) => [v.driverId!, v.id]));

  // Same name already stored under another ID: likely the same person with a new ID.
  const newRows = rows.filter((r) => !known.has(r.personId));
  const sameName = newRows.length
    ? await db.person.findMany({
        where: { OR: newRows.map((r) => ({ fullName: { equals: r.fullName, mode: "insensitive" as const } })), id: { notIn: ids } },
        select: { id: true, fullName: true },
      })
    : [];
  const otherIds = new Map<string, string[]>();
  for (const p of sameName) otherIds.set(p.fullName.toLowerCase(), [...(otherIds.get(p.fullName.toLowerCase()) ?? []), p.id]);

  const warnings: Issue[] = [];
  const skipped: string[] = [];
  const keep: PassengerRow[] = [];
  rows.forEach((r, i) => {
    const line = i + 2;
    const veh = driverOf.get(r.personId);
    if (veh) {
      warnings.push({ line, message: `${r.personId} ${r.fullName} is the driver of ${veh}. They travel as its driver, so this row is skipped.` });
      skipped.push(r.personId);
      return;
    }
    const p = known.get(r.personId);
    if (p && p.fullName.toLowerCase() !== r.fullName.toLowerCase()) {
      warnings.push({ line, message: `${r.personId} was "${p.fullName}" before and is "${r.fullName}" in this file. IDs should stay with one person; importing will rename them.` });
    }
    const dup = !p && otherIds.get(r.fullName.toLowerCase());
    if (dup) {
      warnings.push({ line, message: `${r.fullName} already exists as ${dup.join(", ")} but has the new ID ${r.personId} here. Their history will be split unless the file uses the same ID.` });
    }
    keep.push(r);
  });
  return { rows: keep, warnings, skipped, newPeople: keep.filter((r) => !known.has(r.personId)).length };
}

export async function previewPassengerFile(_prev: PassengerUploadState, form: FormData): Promise<PassengerUploadState> {
  await requireAdmin();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { step: "errors", filename: "", errors: [{ line: null, message: "Choose a CSV file." }] };
  if (file.size > 2_000_000) return { step: "errors", filename: file.name, errors: [{ line: null, message: "File is larger than 2 MB." }] };
  const text = await file.text();
  const { date, rows, errors } = parsePassengerFile(file.name, text);
  if (errors.length || !date) return { step: "errors", filename: file.name, errors };
  const c = await crossCheck(rows);
  if (c.rows.length === 0) return { step: "errors", filename: file.name, errors: [{ line: null, message: "No passengers left after skipping drivers." }, ...c.warnings] };
  const sameDateFiles = await db.passengerFile.count({ where: { movementDate: dateFromYmd(date) } });
  return { step: "preview", filename: file.name, text, date, count: c.rows.length, warnings: c.warnings, skipped: c.skipped, newPeople: c.newPeople, sameDateFiles };
}

export async function importPassengerFile(_prev: PassengerUploadState, form: FormData): Promise<PassengerUploadState> {
  const user = await requireAdmin();
  const text = String(form.get("text") ?? "");
  const filename = String(form.get("filename") ?? "");
  const { date, rows, errors } = parsePassengerFile(filename, text);
  if (errors.length || !date) return { step: "errors", filename, errors };
  const c = await crossCheck(rows);

  const file = await db.$transaction(async (tx) => {
    for (const r of c.rows) {
      await tx.person.upsert({
        where: { id: r.personId },
        create: { id: r.personId, fullName: r.fullName, age: r.age },
        update: { fullName: r.fullName, age: r.age },
      });
    }
    const f = await tx.passengerFile.create({
      data: {
        filename,
        movementDate: dateFromYmd(date),
        uploadedById: user.id,
        rows: { create: c.rows.map((r) => ({ personId: r.personId, fullName: r.fullName, age: r.age })) },
      },
    });
    await audit(user, "passengers.upload", "PassengerFile", f.id, { filename, date, passengers: c.rows.length, skipped: c.skipped }, tx);
    return f;
  });

  revalidatePath("/files");
  redirect(`/movements/new?file=${file.id}`);
}

export async function deletePassengerFile(form: FormData) {
  const user = await requireAdmin();
  const id = String(form.get("id"));
  const used = await db.movement.count({ where: { fileId: id } });
  if (used > 0) return;
  await db.passengerFile.delete({ where: { id } });
  await audit(user, "passengers.delete", "PassengerFile", id);
  revalidatePath("/files");
}
