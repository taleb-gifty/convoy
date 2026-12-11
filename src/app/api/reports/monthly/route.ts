import { getUser } from "@/lib/auth";
import { monthlyReport } from "@/lib/report";
import { completedMovements, monthBounds, routeOptions } from "@/server/reportData";
import { monthlyPdf } from "@/server/pdf";
import { prettyDateTime } from "@/lib/format";

export async function GET(req: Request) {
  const user = await getUser();
  if (!user || user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const month = url.searchParams.get("month") ?? "";
  const route = url.searchParams.get("route") || undefined;
  const b = monthBounds(month);
  if (!b) return new Response("month must be YYYY-MM", { status: 400 });

  const report = monthlyReport(await completedMovements(b.from, b.to, route));
  const label = new Date(`${b.from}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const routeLabel = route ? (await routeOptions()).find((r) => r.key === route)?.label.replace(" → ", " to ") : null;
  const buf = await monthlyPdf(report, {
    title: `Convoy monthly report, ${label}`,
    subtitle: routeLabel ? `${routeLabel} movements.` : "All routes.",
    generated: prettyDateTime(new Date()),
  });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="convoy_${month}_monthly_report.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
