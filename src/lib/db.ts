import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function client(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;
  // Locally: DATABASE_URL in .env. On Netlify: NETLIFY_DB_URL, set by Netlify Database
  // (it points at the right database branch for production and deploy previews).
  const connectionString = process.env.DATABASE_URL ?? process.env.NETLIFY_DB_URL;
  if (!connectionString) throw new Error("No database connection: set DATABASE_URL, or enable Netlify Database (NETLIFY_DB_URL).");
  globalForPrisma.prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  return globalForPrisma.prisma;
}

/** Connects on first use, so builds don't need a database. */
export const db = new Proxy({} as PrismaClient, {
  get(_, prop) {
    const c = client();
    const value = Reflect.get(c, prop, c);
    return typeof value === "function" ? value.bind(c) : value;
  },
});
