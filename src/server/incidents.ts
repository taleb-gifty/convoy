"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin, requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { localToUtc, ymd } from "@/lib/format";
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES, type IncidentCategory, type IncidentSeverity } from "@/lib/incidents";

export type IncidentResult = { ok: boolean; message: string };

function refresh(movementId: string) {
  revalidatePath(`/movements/${movementId}`);
  revalidatePath("/statistics");
}

/** Admins and boarding officers can report an incident on a movement. */
export async function reportIncident(form: FormData): Promise<IncidentResult> {
  const user = await requireUser();
  const movementId = String(form.get("movementId") ?? "");
  const category = String(form.get("category") ?? "") as IncidentCategory;
  const severity = String(form.get("severity") ?? "LOW") as IncidentSeverity;
  const description = String(form.get("description") ?? "").trim();
  const vehicleCode = String(form.get("vehicleCode") ?? "").trim() || null;
  const time = String(form.get("time") ?? "").trim();

  if (!INCIDENT_CATEGORIES.includes(category)) return { ok: false, message: "Choose what happened." };
  if (!INCIDENT_SEVERITIES.includes(severity)) return { ok: false, message: "Choose how serious it was." };
  if (description.length < 3) return { ok: false, message: "Describe what happened." };
  if (description.length > 2000) return { ok: false, message: "Keep the description under 2,000 characters." };
  if (time && !/^\d{2}:\d{2}$/.test(time)) return { ok: false, message: "Enter the time as HH:MM." };

  const m = await db.movement.findUnique({ where: { id: movementId }, select: { id: true, date: true } });
  if (!m) return { ok: false, message: "This movement no longer exists." };

  const i = await db.incident.create({
    data: {
      movementId,
      category,
      severity,
      description,
      vehicleCode,
      occurredAt: time ? localToUtc(ymd(m.date), time) : new Date(),
      reportedById: user.id,
      reportedByName: user.name,
    },
  });
  await audit(user, "incident.report", "Movement", movementId, { incidentId: i.id, category, severity, vehicleCode });
  refresh(movementId);
  return { ok: true, message: "Incident recorded." };
}

export async function deleteIncidentAction(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const i = await db.incident.findUnique({ where: { id } });
  if (!i) return;
  await db.incident.delete({ where: { id } });
  await audit(admin, "incident.delete", "Movement", i.movementId, { incidentId: id, category: i.category, description: i.description });
  refresh(i.movementId);
}
