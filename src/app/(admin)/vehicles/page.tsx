import { db } from "@/lib/db";
import { seatsOf } from "@/lib/seating";
import { setVehicleActive, updateVehicle } from "@/server/vehicles";
import { MessageForm, Submit } from "@/components/forms";
import { VehicleUpload } from "./VehicleUpload";

export const metadata = { title: "Vehicles" };

export default async function VehiclesPage() {
  const vehicles = await db.vehicle.findMany({ include: { driver: true }, orderBy: [{ active: "desc" }, { id: "asc" }] });
  const active = vehicles.filter((v) => v.active);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="h1">Vehicles</h1>
        <p className="muted">
          {active.length} active, {active.reduce((s, v) => s + seatsOf(v), 0)} passenger seats in total.
        </p>
      </div>

      <VehicleUpload />

      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead>
            <tr>
              <th>ID</th><th>Make</th><th>Plate</th><th className="num">Capacity</th><th className="num">Seats</th><th>Driver</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {vehicles.length === 0 && (
              <tr><td colSpan={8} className="muted">No vehicles yet. Upload the vehicle file above.</td></tr>
            )}
            {vehicles.map((v) => (
              <tr key={v.id} className={v.active ? "" : "text-slate-400"}>
                <td className="font-mono">{v.id}</td>
                <td>{v.make}</td>
                <td>{v.plate}</td>
                <td className="num">{v.capacityInclDriver}</td>
                <td className="num">{seatsOf(v)}</td>
                <td>{v.driver ? `${v.driver.fullName} (${v.driver.id})` : "—"}</td>
                <td>{v.active ? "Active" : "Inactive"}</td>
                <td className="whitespace-nowrap">
                  <details className="inline-block">
                    <summary className="btn btn-sm cursor-pointer list-none">Edit</summary>
                    <MessageForm action={updateVehicle} className="mt-2 grid w-72 gap-2 rounded-md border border-slate-200 bg-white p-3 text-slate-800 shadow-md">
                      <input type="hidden" name="id" value={v.id} />
                      <label className="label">Make<input className="input" name="make" defaultValue={v.make} /></label>
                      <label className="label">Plate<input className="input" name="plate" defaultValue={v.plate} /></label>
                      <label className="label">Capacity incl. driver<input className="input" name="capacity" type="number" min={2} max={60} defaultValue={v.capacityInclDriver} /></label>
                      <label className="label">Driver ID<input className="input" name="driverId" defaultValue={v.driverId ?? ""} /></label>
                      <label className="label">Driver name<input className="input" name="driverName" defaultValue={v.driver?.fullName ?? ""} /></label>
                      <Submit className="btn btn-primary btn-sm">Save</Submit>
                    </MessageForm>
                  </details>{" "}
                  <form action={setVehicleActive} className="inline">
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="active" value={String(!v.active)} />
                    <Submit className="btn btn-sm">{v.active ? "Deactivate" : "Activate"}</Submit>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
