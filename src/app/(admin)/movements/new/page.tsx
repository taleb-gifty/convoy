import Link from "next/link";
import { db } from "@/lib/db";
import { prettyDate } from "@/lib/format";
import { createMovement } from "@/server/movements";
import { MessageForm, Submit } from "@/components/forms";

export const metadata = { title: "New movement" };

export default async function NewMovementPage({ searchParams }: PageProps<"/movements/new">) {
  const sp = await searchParams;
  const fileId = typeof sp.file === "string" ? sp.file : "";
  const [files, cities, vehicles] = await Promise.all([
    db.passengerFile.findMany({
      include: { _count: { select: { rows: true } }, movements: { include: { fromCity: true, toCity: true }, orderBy: { time: "desc" } } },
      orderBy: [{ movementDate: "desc" }, { uploadedAt: "desc" }],
      take: 60,
    }),
    db.city.findMany({ orderBy: { name: "asc" } }),
    db.vehicle.count({ where: { active: true } }),
  ]);
  const selected = files.find((f) => f.id === fileId) ?? files[0];

  // Suggest the reverse of the last movement made from this file (e.g. the evening return).
  const last = selected?.movements[0];
  const tyre = cities.find((c) => c.name === "Tyre");
  const beirut = cities.find((c) => c.name === "Beirut");
  const defFrom = last ? last.toCityId : (tyre?.id ?? cities[0]?.id);
  const defTo = last ? last.fromCityId : (beirut?.id ?? cities[1]?.id);

  if (files.length === 0) {
    return (
      <div className="card max-w-xl">
        <h1 className="h1 mb-2">New movement</h1>
        <p>Upload a passenger file first. <Link className="underline" href="/files">Go to passenger files</Link>.</p>
      </div>
    );
  }

  return (
    <div className="card max-w-xl space-y-4">
      <h1 className="h1">New movement</h1>
      {vehicles === 0 && <p className="text-sm text-red-700">There are no active vehicles. <Link className="underline" href="/vehicles">Upload the vehicle file</Link> first.</p>}
      {cities.length < 2 && <p className="text-sm text-red-700">Add at least two <Link className="underline" href="/cities">cities</Link> first.</p>}
      <MessageForm action={createMovement} className="space-y-3">
        <div>
          <label className="label" htmlFor="fileId">Passenger file (sets the date)</label>
          <select className="input" id="fileId" name="fileId" defaultValue={selected?.id}>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {prettyDate(f.movementDate)} · {f.filename} · {f._count.rows} passengers{f.movements.length ? ` · used ${f.movements.length}×` : ""}
              </option>
            ))}
          </select>
        </div>
        {last && (
          <p className="muted">
            This file already has a movement ({last.fromCity.name} → {last.toCity.name} at {last.time}). The return direction is pre-filled.
          </p>
        )}
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="label" htmlFor="time">Time</label>
            <input className="input" id="time" name="time" type="time" required defaultValue={last ? "" : "07:00"} />
          </div>
          <div>
            <label className="label" htmlFor="fromCityId">From</label>
            <select className="input" id="fromCityId" name="fromCityId" defaultValue={defFrom}>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="toCityId">To</label>
            <select className="input" id="toCityId" name="toCityId" defaultValue={defTo}>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <p className="muted">All active vehicles are added and passengers are seated automatically. You can adjust seating next.</p>
        <Submit>Create movement</Submit>
      </MessageForm>
    </div>
  );
}
