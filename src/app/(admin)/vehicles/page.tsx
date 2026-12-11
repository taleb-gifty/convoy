import { Armchair, Bus, Pencil, Power } from "lucide-react";
import { db } from "@/lib/db";
import { seatsOf } from "@/lib/seating";
import { setVehicleActive, updateVehicle } from "@/server/vehicles";
import { MessageForm, Submit } from "@/components/forms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Avatar, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { VehicleUpload } from "./VehicleUpload";

export const metadata = { title: "Vehicles" };

export default async function VehiclesPage() {
  const vehicles = await db.vehicle.findMany({ include: { driver: true }, orderBy: [{ active: "desc" }, { id: "asc" }] });
  const active = vehicles.filter((v) => v.active);
  const seats = active.reduce((s, v) => s + seatsOf(v), 0);

  return (
    <>
      <PageHeader title="Vehicles" description="The fleet and its drivers. Each movement starts with every vehicle in service." />

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <div className="grid grid-cols-2 gap-4 lg:col-span-1 lg:grid-cols-1">
          <StatCard label="In service" value={active.length} icon={Bus} hint={`${vehicles.length - active.length} out of service`} />
          <StatCard label="Passenger seats" value={seats} icon={Armchair} tone="green" hint="Driver seats not counted" />
        </div>
        <div className="lg:col-span-2"><VehicleUpload hasFleet={vehicles.length > 0} /></div>
      </div>

      {vehicles.length === 0 ? (
        <div className="card"><EmptyState icon={Bus} title="No vehicles yet">Upload the vehicle file above to add the fleet.</EmptyState></div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((v) => (
            <div key={v.id} className={`card flex flex-col gap-4 ${v.active ? "" : "bg-slate-50/70"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`flex size-11 items-center justify-center rounded-xl ${v.active ? "bg-brand-50 text-brand-600" : "bg-slate-100 text-slate-400"}`}>
                    <Bus className="size-5" />
                  </div>
                  <div>
                    <div className="font-bold text-ink">{v.id} <span className="font-medium text-slate-500">· {v.make}</span></div>
                    <span className="mt-1 inline-block rounded-md border-2 border-slate-800 bg-surface px-1.5 font-mono text-xs font-bold tracking-wider text-slate-800">{v.plate}</span>
                  </div>
                </div>
                {v.active ? (
                  <span className="badge bg-emerald-50 text-emerald-700 ring-emerald-200"><span className="size-1.5 rounded-full bg-emerald-500" />In service</span>
                ) : (
                  <span className="badge bg-slate-100 text-slate-600 ring-slate-200">Out of service</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                <div>
                  <div className="text-xs text-slate-500">Passenger seats</div>
                  <div className="font-semibold text-ink">{seatsOf(v)} <span className="font-normal text-slate-500">of {v.capacityInclDriver}</span></div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-slate-500">Driver</div>
                  {v.driver ? (
                    <div className="flex items-center gap-1.5 truncate font-semibold text-ink"><Avatar name={v.driver.fullName} size="sm" /><span className="truncate">{v.driver.fullName}</span></div>
                  ) : (
                    <div className="text-slate-400">None</div>
                  )}
                </div>
              </div>

              <div className="mt-auto flex gap-2">
                <details className="relative flex-1">
                  <summary className="btn btn-sm w-full cursor-pointer list-none"><Pencil />Edit</summary>
                  <MessageForm action={updateVehicle} className="popover absolute left-0 z-30 mt-2 grid w-80 gap-3">
                    <input type="hidden" name="id" value={v.id} />
                    <div className="text-sm font-semibold text-ink">Edit {v.id}</div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="label">Make<input className="input" name="make" defaultValue={v.make} /></label>
                      <label className="label">Plate<input className="input" name="plate" defaultValue={v.plate} /></label>
                    </div>
                    <label className="label">Capacity incl. driver<input className="input" name="capacity" type="number" min={2} max={60} defaultValue={v.capacityInclDriver} /></label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="label">Driver ID<input className="input" name="driverId" defaultValue={v.driverId ?? ""} /></label>
                      <label className="label">Driver name<input className="input" name="driverName" defaultValue={v.driver?.fullName ?? ""} /></label>
                    </div>
                    <Submit>Save changes</Submit>
                  </MessageForm>
                </details>
                <form action={setVehicleActive} className="flex-1">
                  <input type="hidden" name="id" value={v.id} />
                  <input type="hidden" name="active" value={String(!v.active)} />
                  {v.active ? (
                    <ConfirmButton className="btn btn-sm w-full" title={`Take ${v.id} out of service?`} body="It won't be added to new movements. Existing movements keep it." confirmLabel="Take out of service">
                      <Power />Take out
                    </ConfirmButton>
                  ) : (
                    <Submit className="btn btn-sm w-full"><Power />Put back</Submit>
                  )}
                </form>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
