import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { manifestData } from "@/server/manifest";
import { STATUS_LABEL } from "@/lib/format";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "Manifests" };

export default async function ManifestPage({ params }: PageProps<"/manifest/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const d = await manifestData(id);
  if (!d) notFound();
  const moving = d.vehicles.filter((v) => v.state === "MOVING");
  const parked = d.vehicles.filter((v) => v.state === "PARKED");

  return (
    <main className="mx-auto w-full max-w-4xl p-4">
      <div className="no-print mb-4 flex flex-wrap gap-2">
        <a className="btn" href={user.role === "ADMIN" ? `/movements/${id}` : `/checkin/${id}`}>← Back</a>
        <PrintButton />
        <a className="btn" href={`/api/manifest/${id}`}>Download PDF</a>
      </div>
      <h1 className="h1">{d.title}</h1>
      <p className="muted mb-4">{d.subtitle} · {moving.length} vehicles{parked.length ? `, ${parked.length} parked (${parked.map((v) => v.vehicleId).join(", ")})` : ""}</p>
      <div className="space-y-4">
        {moving.map((v) => (
          <section key={v.vehicleId} className="card break-inside-avoid print:break-after-page">
            <div className="flex justify-between">
              <h2 className="h2">{v.vehicleId} · {v.make} · {v.plate}</h2>
              <span className="muted">{v.passengers.filter((p) => p.status !== "ABSENT").length}/{v.seats} seats</span>
            </div>
            <p className="mb-2 text-sm">Driver: <strong>{v.driverName ?? "—"}</strong> {v.driverId && <span className="muted">({v.driverId})</span>}</p>
            <table className="tbl">
              <thead><tr><th className="w-8">#</th><th>Passenger</th><th>ID</th><th>Status</th></tr></thead>
              <tbody>
                {v.passengers.map((p, i) => (
                  <tr key={p.personId}>
                    <td>{i + 1}</td>
                    <td>{p.fullName}</td>
                    <td className="font-mono text-xs">{p.personId}</td>
                    <td>{p.status === "PLANNED" ? "☐" : STATUS_LABEL[p.status]}</td>
                  </tr>
                ))}
                {v.passengers.length === 0 && <tr><td colSpan={4} className="muted">No passengers.</td></tr>}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </main>
  );
}
