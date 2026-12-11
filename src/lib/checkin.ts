/** Shared between the officer's device (offline) and the server. No server imports here. */

export type Status = "PLANNED" | "BOARDED" | "ABSENT" | "NOT_CHECKED_IN";

export type Snapshot = {
  movement: {
    id: string;
    date: string;
    time: string;
    from: string;
    to: string;
    status: "DRAFT" | "FINALIZED" | "BOARDING" | "COMPLETED";
    departedAt: string | null;
    arrivedAt: string | null;
  };
  vehicles: {
    id: string;
    vehicleId: string;
    make: string;
    plate: string;
    capacityInclDriver: number;
    driverId: string | null;
    driverName: string | null;
    state: "MOVING" | "PARKED";
  }[];
  assignments: {
    id: string;
    personId: string;
    fullName: string;
    role: "DRIVER" | "PASSENGER";
    movementVehicleId: string | null;
    status: Status;
  }[];
  fetchedAt: string;
};

export type Op =
  | { opId: string; op: "status"; assignmentId: string; status: "BOARDED" | "ABSENT" | "PLANNED"; at: string }
  | { opId: string; op: "driver"; movementVehicleId: string; present: boolean; at: string }
  | { opId: string; op: "move"; assignmentId: string; movementVehicleId: string | null; at: string }
  | { opId: string; op: "time"; field: "departedAt" | "arrivedAt"; value: string | null; at: string }
  | { opId: string; op: "finish"; at: string };

export const seats = (v: { capacityInclDriver: number }) => Math.max(0, v.capacityInclDriver - 1);

export function seatedIn(s: Snapshot, mvId: string) {
  return s.assignments.filter((a) => a.movementVehicleId === mvId && a.role === "PASSENGER" && a.status !== "ABSENT");
}

/**
 * Applies one op to a snapshot copy, mirroring what the server does.
 * Returns an error message if the op can't apply (the op is then dropped).
 */
export function applyLocal(s: Snapshot, op: Op): string | null {
  const m = s.movement;
  if (m.status === "COMPLETED" && op.op !== "time") return "Check-in is finished for this movement.";
  if (op.op !== "time" && m.status === "FINALIZED") m.status = "BOARDING";

  switch (op.op) {
    case "status": {
      const a = s.assignments.find((x) => x.id === op.assignmentId);
      if (!a) return "Unknown person.";
      a.status = op.status;
      return null;
    }
    case "driver": {
      const v = s.vehicles.find((x) => x.id === op.movementVehicleId);
      if (!v) return "Unknown vehicle.";
      const d = s.assignments.find((x) => x.personId === v.driverId);
      if (op.present) {
        v.state = "MOVING";
        if (d) Object.assign(d, { role: "DRIVER", movementVehicleId: v.id, status: "BOARDED" });
      } else {
        v.state = "PARKED";
        for (const a of s.assignments) if (a.movementVehicleId === v.id && a.role === "PASSENGER") a.movementVehicleId = null;
        if (d) Object.assign(d, { role: "DRIVER", movementVehicleId: v.id, status: "ABSENT" });
      }
      return null;
    }
    case "move": {
      const a = s.assignments.find((x) => x.id === op.assignmentId);
      if (!a) return "Unknown person.";
      if (a.role !== "PASSENGER") return "Drivers stay with their vehicle.";
      if (op.movementVehicleId) {
        const v = s.vehicles.find((x) => x.id === op.movementVehicleId);
        if (!v) return "Unknown vehicle.";
        if (v.state === "PARKED") return `${v.vehicleId} is parked.`;
        if (a.movementVehicleId !== v.id && seatedIn(s, v.id).length >= seats(v)) return `${v.vehicleId} is full.`;
      }
      a.movementVehicleId = op.movementVehicleId;
      return null;
    }
    case "time": {
      m[op.field] = op.value;
      return null;
    }
    case "finish": {
      for (const a of s.assignments) if (a.status === "PLANNED") a.status = "NOT_CHECKED_IN";
      m.status = "COMPLETED";
      return null;
    }
  }
}

/** Passengers who are boarded or still expected but have no moving vehicle. */
export function needSeat(s: Snapshot) {
  const moving = new Set(s.vehicles.filter((v) => v.state === "MOVING").map((v) => v.id));
  return s.assignments.filter(
    (a) => a.role === "PASSENGER" && a.status !== "ABSENT" && (!a.movementVehicleId || !moving.has(a.movementVehicleId)),
  );
}

/** Suggests the moving vehicle with the most free seats. */
export function suggestVehicle(s: Snapshot): string | null {
  let best: { id: string; free: number } | null = null;
  for (const v of s.vehicles) {
    if (v.state !== "MOVING") continue;
    const free = seats(v) - seatedIn(s, v.id).length;
    if (free > 0 && (!best || free > best.free)) best = { id: v.id, free };
  }
  return best?.id ?? null;
}
