import Link from "next/link";
import {
  ArrowRight,
  Bus,
  CalendarClock,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  FileUp,
  Plus,
  Armchair,
  TrendingUp,
  Users,
} from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { TZ, dateFromYmd, prettyDate, todayYmd } from "@/lib/format";
import { seatsOf } from "@/lib/seating";
import { monthlyReport } from "@/lib/report";
import { completedMovements, monthBounds } from "@/server/reportData";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, EmptyState, Progress, Route, StatCard } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requireAdmin();
  const todayStr = todayYmd();
  const today = dateFromYmd(todayStr);
  const weekAhead = new Date(today.getTime() + 7 * 86400_000);
  const month = monthBounds(todayStr.slice(0, 7))!;

  const [vehicles, upcoming, unfinished, cities, officers, files, movementCount, monthMoves] = await Promise.all([
    db.vehicle.findMany({ where: { active: true } }),
    db.movement.findMany({
      where: { date: { gte: today }, status: { not: "COMPLETED" } },
      include: {
        fromCity: true,
        toCity: true,
        vehicles: true,
        assignments: { where: { role: "PASSENGER" }, select: { movementVehicleId: true, status: true } },
      },
      orderBy: [{ date: "asc" }, { time: "asc" }],
      take: 12,
    }),
    db.movement.findMany({
      where: { date: { lt: today }, status: { not: "COMPLETED" } },
      include: { fromCity: true, toCity: true },
      orderBy: [{ date: "asc" }, { time: "asc" }],
    }),
    db.city.count(),
    db.user.count({ where: { role: "OFFICER", active: true } }),
    db.passengerFile.count(),
    db.movement.count(),
    completedMovements(month.from, month.to),
  ]);

  const seats = vehicles.reduce((s, v) => s + seatsOf(v), 0);
  const report = monthlyReport(monthMoves);
  const thisWeek = upcoming.filter((m) => m.date <= weekAhead);
  const next = upcoming[0];

  const steps = [
    { done: vehicles.length > 0, label: "Upload the vehicle file", href: "/vehicles" },
    { done: cities >= 2, label: "Set up at least two cities", href: "/cities" },
    { done: officers > 0, label: "Add a boarding officer", href: "/users" },
    { done: files > 0, label: "Upload a passenger file", href: "/files" },
    { done: movementCount > 0, label: "Create your first movement", href: "/movements/new" },
  ];
  const setupLeft = steps.filter((s) => !s.done).length;

  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const firstName = user.name.split(" ")[0];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-600">{prettyDate(today)}</p>
          <h1 className="h1 mt-1">{greeting}, {firstName}</h1>
          <p className="mt-1 text-sm text-slate-500">Here&apos;s what&apos;s happening with your movements.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/files" className="btn"><FileUp />Upload passenger file</Link>
          <Link href="/movements/new" className="btn btn-primary"><Plus />New movement</Link>
        </div>
      </div>

      {setupLeft > 0 && (
        <div className="card-flush">
          <div className="card-header">
            <div>
              <h2 className="h2">Get started</h2>
              <p className="text-sm text-slate-500">{steps.length - setupLeft} of {steps.length} steps done</p>
            </div>
            <div className="w-40"><Progress value={steps.length - setupLeft} max={steps.length} tone="brand" /></div>
          </div>
          <ul className="divide-y divide-slate-100">
            {steps.map((s) => (
              <li key={s.label}>
                <Link href={s.href} className="flex items-center gap-3 px-5 py-3 text-sm transition-colors hover:bg-slate-50">
                  {s.done ? <CheckCircle2 className="size-5 text-emerald-500" /> : <Circle className="size-5 text-slate-300" />}
                  <span className={s.done ? "text-slate-400 line-through" : "font-medium text-ink"}>{s.label}</span>
                  {!s.done && <ArrowRight className="ml-auto size-4 text-slate-400" />}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {unfinished.length > 0 && (
        <Alert tone="warning" title={`${unfinished.length} past movement${unfinished.length > 1 ? "s" : ""} not finished`}>
          Check-in was never closed for:{" "}
          {unfinished.map((m, i) => (
            <span key={m.id}>
              {i > 0 && ", "}
              <Link className="font-medium underline underline-offset-2" href={`/movements/${m.id}`}>
                {prettyDate(m.date)} {m.time} {m.fromCity.name} to {m.toCity.name}
              </Link>
            </span>
          ))}
          . They are left out of reports until onboarding is finished.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">{next ? <NextMovement m={next} /> : <NoUpcoming />}</div>
        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <StatCard label="Active vehicles" value={vehicles.length} icon={Bus} hint={`${seats} passenger seats`} href="/vehicles" />
          <StatCard label="This week" value={thisWeek.length} icon={CalendarClock} hint="upcoming movements" href="/movements" />
          <StatCard label="Carried this month" value={report.totals.passengers} icon={Users} tone="green" hint={`${report.movements} completed movements`} href="/reports" />
          <StatCard
            label="Attendance"
            value={report.attendancePct === null ? "—" : `${report.attendancePct}%`}
            icon={TrendingUp}
            tone={report.attendancePct !== null && report.attendancePct < 90 ? "amber" : "green"}
            hint={`${report.totals.absent} absences this month`}
            href="/reports"
          />
        </div>
      </div>

      <div className="card-flush">
        <div className="card-header">
          <h2 className="h2">Upcoming movements</h2>
          <Link href="/movements" className="link text-sm">View all</Link>
        </div>
        {upcoming.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">Nothing scheduled.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {upcoming.map((m) => {
              const seated = m.assignments.filter((a) => a.movementVehicleId && a.status !== "ABSENT").length;
              const people = m.assignments.filter((a) => a.status !== "ABSENT").length;
              return (
                <li key={m.id}>
                  <Link href={`/movements/${m.id}`} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50">
                    <DateTile date={m.date} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-ink"><Route from={m.fromCity.name} to={m.toCity.name} /></div>
                      <div className="text-sm text-slate-500">
                        {m.time} · {people} passengers · {m.vehicles.filter((v) => v.state === "MOVING").length} vehicles
                        {seated < people && <span className="text-red-600"> · {people - seated} without a seat</span>}
                      </div>
                    </div>
                    <StatusBadge status={m.status} />
                    <ArrowRight className="hidden size-4 text-slate-300 sm:block" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

type Next = {
  id: string;
  date: Date;
  time: string;
  status: string;
  fromCity: { name: string };
  toCity: { name: string };
  vehicles: { state: string; capacityInclDriver: number }[];
  assignments: { movementVehicleId: string | null; status: string }[];
};

function NextMovement({ m }: { m: Next }) {
  const moving = m.vehicles.filter((v) => v.state === "MOVING");
  const capacity = moving.reduce((s, v) => s + seatsOf(v), 0);
  const people = m.assignments.filter((a) => a.status !== "ABSENT");
  const seated = people.filter((a) => a.movementVehicleId).length;
  const boarded = m.assignments.filter((a) => a.status === "BOARDED").length;
  const isDraft = m.status === "DRAFT";
  const action = isDraft
    ? { href: `/movements/${m.id}`, label: "Review seating", icon: Armchair }
    : { href: `/checkin/${m.id}`, label: "Open check-in", icon: ClipboardCheck };

  return (
    <div className="relative h-full overflow-hidden rounded-xl bg-gradient-to-br from-[#009edb] via-[#0077b6] to-[#00639a] p-6 text-white shadow-lg">
      {/* Faint UN emblem as a watermark */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/un-emblem.png" alt="" className="pointer-events-none absolute -right-10 -bottom-12 w-64 opacity-[0.12] brightness-0 invert" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-semibold tracking-wider text-brand-100 uppercase">Next movement</span>
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium ring-1 ring-white/25">
            {m.status === "DRAFT" ? "Draft" : m.status === "FINALIZED" ? "Ready for check-in" : "Boarding"}
          </span>
        </div>
        <div className="mt-4 text-3xl font-bold tracking-tight"><Route from={m.fromCity.name} to={m.toCity.name} className="[&_svg]:text-white/60" /></div>
        <div className="mt-1 text-brand-100">{prettyDate(m.date)} at {m.time}</div>

        <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/15 pt-5">
          <div><div className="text-2xl font-bold tabular-nums">{people.length}</div><div className="text-xs text-brand-100">Passengers</div></div>
          <div><div className="text-2xl font-bold tabular-nums">{moving.length}</div><div className="text-xs text-brand-100">Vehicles</div></div>
          <div>
            <div className="text-2xl font-bold tabular-nums">{isDraft ? `${seated}/${people.length}` : boarded}</div>
            <div className="text-xs text-brand-100">{isDraft ? "Seated" : "Boarded"}</div>
          </div>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/20">
          <div
            className={`h-full rounded-full ${people.length > capacity ? "bg-red-300" : "bg-surface"}`}
            style={{ width: `${Math.min(100, Math.round(((isDraft ? seated : boarded) / Math.max(1, people.length)) * 100))}%` }}
          />
        </div>
        {people.length > capacity && <p className="mt-2 text-sm font-medium text-red-100">Short of {people.length - capacity} seats</p>}

        <Link href={action.href} className="btn mt-6 border-white bg-white text-[#00639a] hover:border-white hover:bg-[#e8f6fd] hover:text-[#00507c]">
          <action.icon />
          {action.label}
        </Link>
      </div>
    </div>
  );
}

function NoUpcoming() {
  return (
    <div className="card flex h-full items-center justify-center">
      <EmptyState
        icon={CalendarClock}
        title="No upcoming movements"
        action={<Link href="/files" className="btn btn-primary"><FileUp />Upload a passenger file</Link>}
      >
        Upload the passenger list for the next trip and Convoy seats everyone for you.
      </EmptyState>
    </div>
  );
}

function DateTile({ date }: { date: Date }) {
  const d = new Date(date);
  const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(d);
  const wd = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(d);
  return (
    <div className="flex w-12 shrink-0 flex-col items-center rounded-lg border border-slate-200 bg-surface py-1 text-center shadow-xs">
      <span className="text-[10px] font-semibold tracking-wide text-brand-600 uppercase">{month}</span>
      <span className="text-lg leading-tight font-bold text-ink tabular-nums">{d.getUTCDate()}</span>
      <span className="text-[10px] text-slate-500">{wd}</span>
    </div>
  );
}
