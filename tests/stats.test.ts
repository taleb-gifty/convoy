import { describe, expect, it } from "vitest";
import { addDays, lastWeeks, uniquePeople, weekStart, weeklyStats } from "@/lib/stats";
import { localToUtc } from "@/lib/format";
import type { ReportMovement } from "@/lib/report";

const mv = (date: string, boarded: number, absent = 0): ReportMovement => ({
  id: date,
  date,
  time: "07:00",
  from: "Tyre",
  to: "Beirut",
  vehicles: [{ state: "MOVING", driverId: "D1" }],
  assignments: [
    { personId: "D1", fullName: "Driver", role: "DRIVER", status: "BOARDED" },
    ...Array.from({ length: boarded }, (_, i) => ({ personId: `P${i}`, fullName: `P${i}`, role: "PASSENGER" as const, status: "BOARDED" as const })),
    ...Array.from({ length: absent }, (_, i) => ({ personId: `A${i}`, fullName: `A${i}`, role: "PASSENGER" as const, status: "ABSENT" as const })),
  ],
});

describe("weekly statistics", () => {
  it("finds the Monday of a week", () => {
    expect(weekStart("2026-12-11")).toBe("2026-12-07"); // Friday
    expect(weekStart("2026-12-07")).toBe("2026-12-07"); // Monday
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // Sunday
  });

  it("lists the last weeks oldest first", () => {
    expect(lastWeeks("2026-12-11", 3)).toEqual(["2026-11-23", "2026-11-30", "2026-12-07"]);
    expect(addDays("2026-12-07", 6)).toBe("2026-12-13");
  });

  it("adds movements and incidents into their week", () => {
    const weeks = lastWeeks("2026-12-16", 2); // 7 Dec, 14 Dec
    const s = weeklyStats(
      weeks,
      [mv("2026-12-11", 3, 1), mv("2026-12-14", 2), mv("2026-12-16", 4), mv("2026-11-01", 9)],
      [{ date: "2026-12-15", severity: "HIGH" }, { date: "2026-12-15", severity: "LOW" }],
    );
    expect(s[0]).toMatchObject({ convoys: 1, people: 4, passengers: 3, absent: 1, vehicleTrips: 1, incidents: 0 });
    expect(s[1]).toMatchObject({ convoys: 2, people: 8, passengers: 6, incidents: 2, seriousIncidents: 1 });
  });

  it("counts each person once", () => {
    expect(uniquePeople([mv("2026-12-11", 3), mv("2026-12-14", 2)])).toBe(4); // D1, P0, P1, P2
  });

  it("reads incident times as Beirut time, summer and winter", () => {
    expect(localToUtc("2026-12-11", "07:30").toISOString()).toBe("2026-12-11T05:30:00.000Z");
    expect(localToUtc("2026-07-01", "07:30").toISOString()).toBe("2026-07-01T04:30:00.000Z");
  });
});
