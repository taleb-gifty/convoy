import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Netlify DB sets NETLIFY_DATABASE_URL; locally use DATABASE_URL in .env.
    url: process.env.DATABASE_URL ?? process.env.NETLIFY_DATABASE_URL ?? "",
  },
});
