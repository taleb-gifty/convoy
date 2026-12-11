import { timingSafeEqual } from "node:crypto";
import { getUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { blobStore, buildBackup } from "@/server/backup";

function secretOk(req: Request) {
  const want = process.env.BACKUP_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!want || !got || want.length !== got.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(got));
}

/** Admin: download a backup now. ?stored=<key> downloads one saved by the schedule. */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user || user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const key = new URL(req.url).searchParams.get("stored");
  if (key) {
    const store = await blobStore();
    const data = store ? await store.get(key, { type: "arrayBuffer" }).catch(() => null) : null;
    if (!data) return new Response("Not found", { status: 404 });
    return new Response(data, { headers: { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${key}"` } });
  }
  const b = await buildBackup();
  await audit(user, "backup.download", "Backup", b.filename);
  return new Response(new Uint8Array(b.data), {
    headers: { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${b.filename}"`, "Cache-Control": "no-store" },
  });
}

/** Scheduled function: build a backup and keep it in Netlify Blobs. */
export async function POST(req: Request) {
  if (!secretOk(req)) return new Response("Forbidden", { status: 403 });
  const store = await blobStore();
  if (!store) return new Response("Blob storage not available", { status: 503 });
  const b = await buildBackup();
  await store.set(b.filename, new Uint8Array(b.data).buffer as ArrayBuffer);
  await audit(null, "backup.scheduled", "Backup", b.filename, { bytes: b.data.length });
  return Response.json({ stored: b.filename, bytes: b.data.length });
}
