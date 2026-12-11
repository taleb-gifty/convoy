import { getUser } from "@/lib/auth";
import { manifestData } from "@/server/manifest";
import { manifestPdf } from "@/server/pdf";
import { ymd } from "@/lib/format";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new Response("Signed out", { status: 401 });
  const { id } = await params;
  const d = await manifestData(id);
  if (!d) return new Response("Not found", { status: 404 });
  const buf = await manifestPdf({ title: d.title, subtitle: d.subtitle }, d.vehicles.filter((v) => v.state === "MOVING"));
  const name = `manifest_${ymd(d.movement.date)}_${d.movement.time.replace(":", "")}.pdf`;
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}"`, "Cache-Control": "no-store" },
  });
}
