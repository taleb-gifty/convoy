import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Locally: DATABASE_URL in .env. On Netlify DB (Neon), migrations use the
    // direct (unpooled) connection; the app itself uses the pooled one (src/lib/db.ts).
    url:
      process.env.DATABASE_URL ??
      process.env.NETLIFY_DATABASE_URL_UNPOOLED ??
      process.env.NETLIFY_DATABASE_URL ??
      "",
  },
});
