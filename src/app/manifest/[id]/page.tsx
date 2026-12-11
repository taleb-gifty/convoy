import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, Bus, FileDown } from "lucide-react";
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
        <a className="btn" href={user.role === "ADMIN" ? `/movements/${id}` : `/checkin/${id}`}><ArrowLeft />Back</a>
        <div className="ml-auto flex gap-2">
          <a className="btn" href={`/api/manifest/${id}`}><FileDown />PDF</a>
          <PrintButton />
        </div>
      </div>
      <div className="mb-5 flex items-center gap-4 border-b-2 border-brand-500 pb-4">
        <Image src="/brand/un-emblem.png" alt="United Nations" width={267} height={232} className="h-12 w-auto" priority />
        <div>
          <div className="eyebrow text-brand-600">Convoy · Vehicle manifests</div>
          <h1 className="h1">{d.title}</h1>
        </div>
      </div>
      <p className="mb-4 text-sm text-slate-600">{d.subtitle} · {moving.length} vehicles{parked.length ? `, ${parked.length} parked (${parked.map((v) => v.vehicleId).join(", ")})` : ""}</p>
      <div className="space-y-4">
        {moving.map((v) => (
          <section key={v.vehicleId} className="card break-inside-avoid print:break-after-page">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="h2 flex items-center gap-2"><Bus className="size-5 text-brand-600" />{v.vehicleId} · {v.make} <span className="font-mono text-sm text-slate-500">{v.plate}</span></h2>
              <span className="text-sm font-semibold text-slate-600">{v.passengers.filter((p) => p.status !== "ABSENT").length}/{v.seats} seats</span>
            </div>
            <p className="mb-3 text-sm">Driver: <strong>{v.driverName ?? "—"}</strong> {v.driverId && <span className="muted">({v.driverId})</span>}</p>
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
