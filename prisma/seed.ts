/**
 * Local development seed: cities plus a dev admin and a dev officer.
 * Reads DEV_ADMIN_EMAIL / DEV_OFFICER_EMAIL / DEV_PASSWORD from .env.
 * On Netlify, don't run this: create the first admin on the login page instead.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  for (const name of ["Tyre", "Beirut"]) await db.city.upsert({ where: { name }, create: { name }, update: {} });
  const pw = process.env.DEV_PASSWORD;
  if (!pw) {
    console.log("DEV_PASSWORD not set: created cities only.");
    return;
  }
  const passwordHash = await bcrypt.hash(pw, 10);
  const users = [
    { email: process.env.DEV_ADMIN_EMAIL ?? "admin@convoy.test", name: "Dev Admin", role: "ADMIN" as const },
    { email: process.env.DEV_OFFICER_EMAIL ?? "officer@convoy.test", name: "Dev Officer", role: "OFFICER" as const },
  ];
  for (const u of users) {
    await db.user.upsert({ where: { email: u.email }, create: { ...u, passwordHash }, update: { passwordHash, active: true } });
    console.log(`User ${u.email} (${u.role})`);
  }
}

main().finally(() => db.$disconnect());
