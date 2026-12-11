import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    // Netlify Database applies these itself before each production deploy goes live.
    path: "netlify/database/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Locally: DATABASE_URL in .env. On Netlify: NETLIFY_DB_URL (Netlify Database).
    url: process.env.DATABASE_URL ?? process.env.NETLIFY_DB_URL ?? "",
  },
});
