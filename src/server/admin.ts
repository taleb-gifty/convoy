"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, destroySession, hashPassword, requireAdmin, verifyLogin } from "@/lib/auth";
import { audit } from "@/lib/audit";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function loginAction(_prev: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const user = await verifyLogin(email, password);
  if (!user) return "Wrong email or password.";
  await createSession(user.id);
  await audit({ id: user.id, email: user.email, name: user.name, role: user.role }, "auth.login", "User", user.id);
  redirect(user.role === "OFFICER" ? "/checkin" : "/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}

/** Only works while there are no users at all: creates the first admin. */
export async function setupFirstAdmin(_prev: string | null, form: FormData): Promise<string | null> {
  if ((await db.user.count()) > 0) return "Setup is already done. Sign in instead.";
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!EMAIL_RE.test(email)) return "Enter a valid email.";
  if (!name) return "Enter a name.";
  if (password.length < 10) return "Use a password of at least 10 characters.";
  const user = await db.user.create({ data: { email, name, role: "ADMIN", passwordHash: await hashPassword(password) } });
  await db.city.createMany({ data: [{ name: "Tyre" }, { name: "Beirut" }], skipDuplicates: true });
  await audit({ id: user.id, email, name, role: "ADMIN" }, "setup.first_admin", "User", user.id);
  await createSession(user.id);
  redirect("/");
}

export async function createUserAction(_prev: string | null, form: FormData): Promise<string | null> {
  const admin = await requireAdmin();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim();
  const role = form.get("role") === "ADMIN" ? "ADMIN" : "OFFICER";
  const password = String(form.get("password") ?? "");
  if (!EMAIL_RE.test(email)) return "Enter a valid email.";
  if (!name) return "Enter a name.";
  if (password.length < 10) return "Use a password of at least 10 characters.";
  if (await db.user.findUnique({ where: { email } })) return "A user with that email already exists.";
  const u = await db.user.create({ data: { email, name, role, passwordHash: await hashPassword(password) } });
  await audit(admin, "user.create", "User", u.id, { email, role });
  revalidatePath("/users");
  return `Created ${name}. Give them the password you set; they can't change it themselves yet, so an admin resets it.`;
}

export async function resetPasswordAction(_prev: string | null, form: FormData): Promise<string | null> {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const password = String(form.get("password") ?? "");
  if (password.length < 10) return "Use a password of at least 10 characters.";
  await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  await db.session.deleteMany({ where: { userId: id } });
  await audit(admin, "user.reset_password", "User", id);
  return "Password reset. They have been signed out everywhere.";
}

export async function setUserActive(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const active = form.get("active") === "true";
  if (id === admin.id && !active) return;
  await db.user.update({ where: { id }, data: { active } });
  if (!active) await db.session.deleteMany({ where: { userId: id } });
  await audit(admin, active ? "user.activate" : "user.deactivate", "User", id);
  revalidatePath("/users");
}

export async function addCityAction(_prev: string | null, form: FormData): Promise<string | null> {
  const admin = await requireAdmin();
  const name = String(form.get("name") ?? "").trim();
  if (!name) return "Enter a city name.";
  const exists = await db.city.findFirst({ where: { name: { equals: name, mode: "insensitive" } } });
  if (exists) return `${exists.name} already exists.`;
  const c = await db.city.create({ data: { name } });
  await audit(admin, "city.create", "City", c.id, { name });
  revalidatePath("/cities");
  return null;
}

export async function deleteCityAction(form: FormData) {
  const admin = await requireAdmin();
  const id = String(form.get("id"));
  const used = await db.movement.count({ where: { OR: [{ fromCityId: id }, { toCityId: id }] } });
  if (used) return;
  await db.city.delete({ where: { id } });
  await audit(admin, "city.delete", "City", id);
  revalidatePath("/cities");
}
