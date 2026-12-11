import Link from "next/link";
import { db } from "@/lib/db";

export const metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: PageProps<"/people">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const people = await db.person.findMany({
    where: q ? { OR: [{ id: { contains: q, mode: "insensitive" } }, { fullName: { contains: q, mode: "insensitive" } }] } : {},
    include: { vehicles: { where: { active: true } }, _count: { select: { assignments: true } } },
    orderBy: { id: "asc" },
    take: 300,
  });

  return (
    <div className="space-y-4">
      <h1 className="h1">People</h1>
      <form className="flex gap-2">
        <input className="input max-w-xs" name="q" placeholder="Search name or ID" defaultValue={q} />
        <button className="btn">Search</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>ID</th><th>Name</th><th className="num">Age</th><th>Role</th><th className="num">Movements</th></tr></thead>
          <tbody>
            {people.length === 0 && <tr><td colSpan={5} className="muted">No one found.</td></tr>}
            {people.map((p) => (
              <tr key={p.id}>
                <td className="font-mono"><Link className="text-brand-700 hover:underline" href={`/people/${p.id}`}>{p.id}</Link></td>
                <td>{p.fullName}</td>
                <td className="num">{p.age ?? "—"}</td>
                <td>{p.vehicles.length ? `Driver of ${p.vehicles.map((v) => v.id).join(", ")}` : "Passenger"}</td>
                <td className="num">{p._count.assignments}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {people.length === 300 && <p className="muted">Showing the first 300. Search to narrow down.</p>}
    </div>
  );
}
