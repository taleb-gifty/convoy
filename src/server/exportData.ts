import "server-only";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { dateFromYmd, prettyDateTime, STATUS_LABEL, ymd } from "@/lib/format";
import { movementRow } from "@/lib/report";
import { toCsv } from "@/lib/csv";

export type Table = { name: string; header: string[]; rows: (string | number | null)[][] };

/** Every movement (any status) in the range, with one row per person. */
export async function exportTables(fromYmd: string, toYmd: string): Promise<Table[]> {
  const ms = await db.movement.findMany({
    where: { date: { gte: dateFromYmd(fromYmd), lte: dateFromYmd(toYmd) } },
    include: { fromCity: true, toCity: true, file: true, vehicles: true, assignments: { orderBy: { fullName: "asc" } } },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });

  const movements: Table = {
    name: "Movements",
    header: ["Date", "Time", "From", "To", "Status", "Passenger file", "Planned", "Boarded", "Passengers carried", "Absent", "Not checked in", "Vehicles moved", "Parked", "Departed", "Arrived", "Movement ID"],
    rows: ms.map((m) => {
      const r = movementRow({
        id: m.id, date: ymd(m.date), time: m.time, from: m.fromCity.name, to: m.toCity.name,
        vehicles: m.vehicles.map((v) => ({ state: v.state, driverId: v.driverId })),
        assignments: m.assignments.map((a) => ({ personId: a.personId, fullName: a.fullName, role: a.role, status: a.status })),
      });
      const done = m.status === "COMPLETED";
      return [
        ymd(m.date), m.time, m.fromCity.name, m.toCity.name, STATUS_LABEL[m.status], m.file.filename,
        r.planned, done ? r.boarded : null, done ? r.passengers : null, done ? r.absent : null, done ? r.notCheckedIn : null,
        done ? r.vehiclesMoved : null, done ? r.parked : null,
        m.departedAt ? prettyDateTime(m.departedAt) : null, m.arrivedAt ? prettyDateTime(m.arrivedAt) : null, m.id,
      ];
    }),
  };

  const attendance: Table = {
    name: "Attendance",
    header: ["Date", "Time", "From", "To", "Person ID", "Full name", "Role", "Vehicle", "Plate", "Status", "Checked at", "Movement ID"],
    rows: ms.flatMap((m) => {
      const byId = new Map(m.vehicles.map((v) => [v.id, v]));
      return m.assignments.map((a) => {
        const v = a.movementVehicleId ? byId.get(a.movementVehicleId) : undefined;
        return [
          ymd(m.date), m.time, m.fromCity.name, m.toCity.name, a.personId, a.fullName,
          a.role === "DRIVER" ? "Driver" : "Passenger", v?.vehicleId ?? null, v?.plate ?? null,
          STATUS_LABEL[a.status], a.checkedAt ? prettyDateTime(a.checkedAt) : null, m.id,
        ];
      });
    }),
  };

  return [movements, attendance];
}

export async function toXlsx(tables: Table[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Convoy";
  for (const t of tables) {
    const ws = wb.addWorksheet(t.name);
    ws.addRow(t.header).font = { bold: true };
    t.rows.forEach((r) => ws.addRow(r));
    ws.views = [{ state: "frozen", ySplit: 1 }];
    t.header.forEach((h, i) => {
      const longest = Math.max(h.length, ...t.rows.slice(0, 500).map((r) => String(r[i] ?? "").length));
      ws.getColumn(i + 1).width = Math.min(40, longest + 2);
    });
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: t.header.length } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function tableToCsv(t: Table): string {
  return "﻿" + toCsv([t.header, ...t.rows]);
}
