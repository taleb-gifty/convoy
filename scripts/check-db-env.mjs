// Runs before the Netlify build so a missing database gives a clear message
// instead of Prisma's "Connection url is empty".
const url =
  process.env.DATABASE_URL ||
  process.env.NETLIFY_DATABASE_URL_UNPOOLED ||
  process.env.NETLIFY_DATABASE_URL;

if (!url) {
  console.error(`
No database is connected to this site.

In Netlify: open the project → Extensions → Neon (Netlify DB) → Add database
(or run "npx netlify db init"). That sets NETLIFY_DATABASE_URL, then trigger
the deploy again. A different Postgres works too: set DATABASE_URL under
Project configuration → Environment variables.
`);
  process.exit(1);
}
console.log("Database connection found.");
