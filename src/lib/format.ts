export const TZ = process.env.NEXT_PUBLIC_APP_TIMEZONE || "Asia/Beirut";

/** A @db.Date value comes back as midnight UTC; format it without shifting the day. */
export function ymd(d: Date | string): string {
  if (typeof d === "string") return d.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function prettyDate(d: Date | string): string {
  const s = ymd(d);
  const [y, m, day] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function prettyTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
}

export function prettyDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  });
}

/** Today's date (YYYY-MM-DD) in the app timezone. */
export function todayYmd(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function dateFromYmd(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

export const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  FINALIZED: "Finalized",
  BOARDING: "Boarding",
  COMPLETED: "Completed",
  PLANNED: "Planned",
  BOARDED: "Boarded",
  ABSENT: "Absent",
  NOT_CHECKED_IN: "Not checked in",
};

/** Convert a local date and time (in the app timezone) to the real instant. */
export function localToUtc(dateYmd: string, hhmm: string): Date {
  const [y, mo, d] = dateYmd.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // How far the timezone is from UTC at that moment (handles summer time).
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
      .formatToParts(new Date(guess))
      .map((p) => [p.type, p.value]),
  );
  const asLocal = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess - (asLocal - guess));
}
