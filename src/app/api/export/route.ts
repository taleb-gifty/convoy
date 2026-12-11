import { getUser } from "@/lib/auth";
import { exportTables, tableToCsv, toXlsx } from "@/server/exportData";

const YMD = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: Request) {
  const user = await getUser();
  if (!user || user.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "";
  const to = url.searchParams.get("to") ?? "";
  const format = url.searchParams.get("format") ?? "xlsx";
  if (!YMD.test(from) || !YMD.test(to) || from > to) return new Response("from/to must be YYYY-MM-DD and from <= to", { status: 400 });

  const tables = await exportTables(from, to);
  const base = `convoy_${from}_to_${to}`;
  if (format === "csv" || format === "csv-attendance") {
    const which = format === "csv-attendance" ? tables[1] : tables[0];
    return new Response(tableToCsv(which), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}_${which.name.toLowerCase()}.csv"`,
      },
    });
  }
  const buf = await toXlsx(tables);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
    },
  });
}
