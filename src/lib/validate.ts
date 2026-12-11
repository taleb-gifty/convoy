import { parseCsv } from "./csv";

export type Issue = { line: number | null; message: string };

export type VehicleRow = {
  vehicleId: string;
  make: string;
  capacityInclDriver: number;
  plate: string;
  driverId: string;
  driverName: string;
};

export type PassengerRow = {
  personId: string;
  fullName: string;
  age: number | null;
};

export const VEHICLE_HEADERS = [
  "vehicle_id",
  "make",
  "capacity_incl_driver",
  "plate",
  "driver_employee_id",
  "driver_name",
];

export const PASSENGER_HEADERS = ["passenger_id", "full_name", "age"];

const ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

function checkHeaders(got: string[] | undefined, want: string[]): Issue[] {
  if (!got) return [{ line: null, message: "The file is empty." }];
  const norm = got.map((h) => h.toLowerCase());
  if (norm.length === want.length && norm.every((h, i) => h === want[i])) return [];
  return [
    {
      line: 1,
      message: `Header must be exactly: ${want.join(",")} (found: ${got.join(",")})`,
    },
  ];
}

export function parseVehicleFile(text: string): { rows: VehicleRow[]; errors: Issue[] } {
  const table = parseCsv(text);
  const errors = checkHeaders(table[0], VEHICLE_HEADERS);
  if (errors.length) return { rows: [], errors };

  const rows: VehicleRow[] = [];
  const seenIds = new Map<string, number>();
  const seenPlates = new Map<string, number>();
  const seenDrivers = new Map<string, number>();

  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    if (cells.length !== VEHICLE_HEADERS.length) {
      errors.push({ line, message: `Expected ${VEHICLE_HEADERS.length} columns, found ${cells.length}.` });
      return;
    }
    const [vehicleId, make, capRaw, plate, driverId, driverName] = cells;
    const before = errors.length;
    if (!ID_RE.test(vehicleId)) errors.push({ line, message: `Invalid vehicle_id "${vehicleId}".` });
    if (!make) errors.push({ line, message: "make is empty." });
    if (!plate) errors.push({ line, message: "plate is empty." });
    const cap = Number(capRaw);
    if (!/^\d+$/.test(capRaw) || cap < 2 || cap > 60)
      errors.push({ line, message: `capacity_incl_driver must be a whole number from 2 to 60 (found "${capRaw}").` });
    if (!ID_RE.test(driverId)) errors.push({ line, message: `Invalid driver_employee_id "${driverId}".` });
    if (!driverName) errors.push({ line, message: "driver_name is empty." });

    const dupe = (m: Map<string, number>, key: string, label: string) => {
      const k = key.toUpperCase();
      if (m.has(k)) errors.push({ line, message: `Duplicate ${label} "${key}" (also on line ${m.get(k)}).` });
      else m.set(k, line);
    };
    if (vehicleId) dupe(seenIds, vehicleId, "vehicle_id");
    if (plate) dupe(seenPlates, plate, "plate");
    if (driverId) dupe(seenDrivers, driverId, "driver (one driver per vehicle)");

    if (errors.length === before) {
      rows.push({ vehicleId, make, capacityInclDriver: cap, plate, driverId, driverName });
    }
  });

  if (table.length < 2) errors.push({ line: null, message: "The file has no vehicles." });
  return { rows, errors };
}

/** Reads YYYY-MM-DD at the end of the filename (before .csv). */
export function dateFromFilename(filename: string): string | null {
  const m = /(\d{4})-(\d{2})-(\d{2})\.csv$/i.exec(filename.trim());
  if (!m) return null;
  const [, y, mo, d] = m;
  const dt = new Date(Date.UTC(+y, +mo - 1, +d));
  if (dt.getUTCFullYear() !== +y || dt.getUTCMonth() !== +mo - 1 || dt.getUTCDate() !== +d) return null;
  return `${y}-${mo}-${d}`;
}

export function parsePassengerFile(
  filename: string,
  text: string,
): { date: string | null; rows: PassengerRow[]; errors: Issue[] } {
  const errors: Issue[] = [];
  const date = dateFromFilename(filename);
  if (!date)
    errors.push({
      line: null,
      message: `The filename must end with the movement date, e.g. passengers_2026-12-14.csv (got "${filename}").`,
    });

  const table = parseCsv(text);
  const headerErrors = checkHeaders(table[0], PASSENGER_HEADERS);
  if (headerErrors.length) return { date, rows: [], errors: [...errors, ...headerErrors] };

  const rows: PassengerRow[] = [];
  const seen = new Map<string, number>();
  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    if (cells.length !== PASSENGER_HEADERS.length) {
      errors.push({ line, message: `Expected ${PASSENGER_HEADERS.length} columns, found ${cells.length}.` });
      return;
    }
    const [personId, fullName, ageRaw] = cells;
    const before = errors.length;
    if (!ID_RE.test(personId)) errors.push({ line, message: `Invalid passenger_id "${personId}".` });
    if (!fullName) errors.push({ line, message: "full_name is empty." });
    let age: number | null = null;
    if (ageRaw !== "") {
      if (!/^\d+$/.test(ageRaw) || +ageRaw > 120) errors.push({ line, message: `age must be a whole number (found "${ageRaw}").` });
      else age = +ageRaw;
    }
    const k = personId.toUpperCase();
    if (seen.has(k)) errors.push({ line, message: `Duplicate passenger_id "${personId}" (also on line ${seen.get(k)}).` });
    else seen.set(k, line);
    if (errors.length === before) rows.push({ personId, fullName, age });
  });

  if (table.length < 2) errors.push({ line: null, message: "The file has no passengers." });
  return { date, rows, errors };
}
