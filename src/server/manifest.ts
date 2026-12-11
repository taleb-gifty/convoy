import "server-only";
import { db } from "@/lib/db";
import { prettyDate } from "@/lib/format";
import { seatsOf } from "@/lib/seating";
import type { ManifestVehicle } from "./pdf";

export async function manifestData(movementId: string) {
  const m = await db.movement.findUnique({
    where: { id: movementId },
    include: {
      fromCity: true,
      toCity: true,
      vehicles: { orderBy: { sortOrder: "asc" } },
      assignments: { orderBy: { fullName: "asc" } },
    },
  });
  if (!m) return null;
  const vehicles: ManifestVehicle[] = m.vehicles.map((v) => ({
    vehicleId: v.vehicleId,
    make: v.make,
    plate: v.plate,
    driverName: v.driverName,
    driverId: v.driverId,
    state: v.state,
    seats: seatsOf(v),
    passengers: m.assignments
      .filter((a) => a.movementVehicleId === v.id && a.role === "PASSENGER")
      .map((a) => ({ personId: a.personId, fullName: a.fullName, status: a.status })),
  }));
  return {
    movement: m,
    title: `${m.fromCity.name} to ${m.toCity.name}`,
    subtitle: `${prettyDate(m.date)} at ${m.time}`,
    vehicles,
  };
}
