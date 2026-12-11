export type SeatVehicle = {
  id: string;
  capacityInclDriver: number;
  parked: boolean;
  sortOrder: number;
  /** Passengers already seated in this vehicle. */
  load: number;
};

export const seatsOf = (v: { capacityInclDriver: number }) => Math.max(0, v.capacityInclDriver - 1);

/**
 * Seats passengers one by one in the moving vehicle that is least full
 * (by share of seats used), ties broken by sortOrder. This spreads people
 * evenly instead of packing the first vehicles.
 * Returns personId -> vehicleId for everyone who got a seat, plus who didn't.
 */
export function autoAssign(
  vehicles: SeatVehicle[],
  personIds: string[],
): { placed: Map<string, string>; unplaced: string[] } {
  const pool = vehicles
    .filter((v) => !v.parked && seatsOf(v) > 0)
    .map((v) => ({ ...v, seats: seatsOf(v) }));
  const placed = new Map<string, string>();
  const unplaced: string[] = [];

  for (const pid of personIds) {
    let best: (typeof pool)[number] | null = null;
    for (const v of pool) {
      if (v.load >= v.seats) continue;
      if (
        !best ||
        v.load / v.seats < best.load / best.seats ||
        (v.load / v.seats === best.load / best.seats && v.sortOrder < best.sortOrder)
      ) {
        best = v;
      }
    }
    if (!best) {
      unplaced.push(pid);
      continue;
    }
    best.load++;
    placed.set(pid, best.id);
  }
  return { placed, unplaced };
}

export type CapacitySummary = {
  seats: number;
  needed: number;
  shortfall: number;
};

/** needed = passengers in the file + drivers of parked vehicles (who ride as passengers). */
export function capacitySummary(
  vehicles: { capacityInclDriver: number; parked: boolean; hasDriver: boolean }[],
  passengerCount: number,
): CapacitySummary {
  const seats = vehicles.filter((v) => !v.parked).reduce((s, v) => s + seatsOf(v), 0);
  const needed = passengerCount + vehicles.filter((v) => v.parked && v.hasDriver).length;
  return { seats, needed, shortfall: Math.max(0, needed - seats) };
}

/** Fisher-Yates shuffle (returns a new array). */
export function shuffled<T>(items: T[], random: () => number = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
