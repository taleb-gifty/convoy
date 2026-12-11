// Netlify scheduled function: asks the app to save a full backup to Netlify Blobs
// on the 1st of every month. Needs BACKUP_SECRET set in the site's environment.
import type { Config } from "@netlify/functions";

export default async () => {
  const base = process.env.URL;
  const secret = process.env.BACKUP_SECRET;
  if (!base || !secret) {
    console.error("monthly-backup: URL or BACKUP_SECRET is not set");
    return;
  }
  const r = await fetch(`${base}/api/backup`, { method: "POST", headers: { Authorization: `Bearer ${secret}` } });
  console.log("monthly-backup:", r.status, await r.text());
};

export const config: Config = { schedule: "0 2 1 * *" };
