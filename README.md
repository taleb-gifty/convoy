# Convoy

Plans and runs vehicle movements between cities: upload the fleet and a dated passenger list, seat everyone, check people in on the day (works offline), and report on it.

## How it's used

1. **Vehicles** → upload `vehicles.csv` (`vehicle_id,make,capacity_incl_driver,plate,driver_employee_id,driver_name`). You see what will be added, changed or deactivated before applying.
2. **Passenger files** → upload `anything_YYYY-MM-DD.csv` (`passenger_id,full_name,age`). The date in the filename is the movement date.
3. **New movement** → pick the file, time and the two cities. Every active vehicle is added and passengers are seated evenly. One file can be used for several movements (e.g. morning trip and evening return; the return direction is pre-filled).
4. **Seating board** → drag passengers between vehicles (or use each name's ▾ menu), park vehicles you don't need, add/remove people. **Finalize** is blocked while anyone lacks a seat.
5. **Check-in** (boarding officer, phone or tablet) → mark each driver Present/Absent and each passenger Boarded/Absent, move people if a driver doesn't come, record departure/arrival, then **Finish onboarding**. Open the check-in list once while online: those movements then work with no connection and sync later.
6. **Reports** → monthly PDF (same layout as the sample), per-vehicle manifests (print or PDF), Excel/CSV export, each person's history, backups.

Roles: **Admin** (everything) and **Boarding officer** (check-in and manifests only). Every change is in the **Audit log**.

## Stack

Next.js 16 (App Router, TypeScript) · PostgreSQL via Prisma 7 · Tailwind · React-PDF · ExcelJS · a small service worker + IndexedDB for offline check-in.

Key code: `src/lib` (pure logic: CSV checks, seating, report math, offline ops), `src/server` (database actions), `src/app` (pages and API routes), `public/sw.js` (offline cache).

## Run locally

Needs Node 20.19+ and PostgreSQL.

```bash
cp .env.example .env        # then edit DATABASE_URL / DEV_PASSWORD
npm install
npx prisma migrate dev       # creates tables
npx prisma db seed           # cities + dev admin/officer from .env
npm run dev                  # http://localhost:3000
```

Without seeding, the login page offers to create the first admin.

Offline check-in only works in a production build (`npm run build && npm start`); the dev server's live reload needs a connection.

## Tests

```bash
npm run db:test:setup        # once: tables in the convoy_test database
npm test
```

They cover the CSV checks (against the real files in `../Passengers Files` and `../Vehicles Files`), seat assignment, the report math (rebuilt from `SAMPLE_2026-12_monthly_report.pdf`, every total must match), offline check-in rules, and a full database flow including a no-show driver and re-sent offline changes.

## Deploy to Netlify

1. Put this folder in a Git repository (GitHub, GitLab or Bitbucket) and push it.
2. In Netlify: **Add new site → Import an existing project**, pick the repository. Build settings come from `netlify.toml`.
3. Database: nothing to set up. The app uses **Netlify Database** (`@netlify/database` is a dependency), so Netlify creates it on the first deploy and sets `NETLIFY_DB_URL`. Netlify Database needs a credit-based plan.
4. **Project configuration → Environment variables**: add `BACKUP_SECRET` (any long random string).
5. Deploy. Netlify applies the migrations in `netlify/database/migrations/` just before the deploy goes live; a failed migration blocks the deploy. Deploy previews get their own copy of the database.
6. Open the site and create the first admin on the login page. Then add the boarding officer under **Users**.
7. Optional: **Domain management** to use your own domain instead of `*.netlify.app`.

Backups: a scheduled function (`netlify/functions/monthly-backup.mts`) saves a full gzipped JSON copy to Netlify Blobs on the 1st of each month; they're listed under **Reports → Backups**. Netlify Database also keeps its own history for restores.
