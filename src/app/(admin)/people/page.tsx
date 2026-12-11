import Link from "next/link";
import { ChevronRight, Search, Users } from "lucide-react";
import { db } from "@/lib/db";
import { Avatar, EmptyState, PageHeader } from "@/components/ui";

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
    <>
      <PageHeader title="People" description="Everyone who has appeared in a passenger or vehicle file, with their movement history." />
      <form className="mb-4 flex max-w-md gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input className="input pl-9" name="q" placeholder="Search name or ID" defaultValue={q} aria-label="Search people" />
        </div>
        <button className="btn">Search</button>
        {q && <Link href="/people" className="btn btn-ghost">Clear</Link>}
      </form>
      <div className="card-flush">
        {people.length === 0 ? (
          <EmptyState icon={Users} title={q ? `No one matches “${q}”` : "No people yet"}>{q ? "Try another name or ID." : "People are added when you upload passenger and vehicle files."}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Name</th><th className="num">Age</th><th>Role</th><th className="num">Movements</th><th className="w-8" /></tr></thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id} className="relative">
                    <td>
                      <Link href={`/people/${p.id}`} className="flex items-center gap-3 after:absolute after:inset-0">
                        <Avatar name={p.fullName} />
                        <span><span className="block font-medium text-ink">{p.fullName}</span><span className="font-mono text-xs text-slate-500">{p.id}</span></span>
                      </Link>
                    </td>
                    <td className="num">{p.age ?? "—"}</td>
                    <td>
                      {p.vehicles.length ? (
                        <span className="badge bg-brand-50 text-brand-700 ring-brand-200">Driver · {p.vehicles.map((v) => v.id).join(", ")}</span>
                      ) : (
                        <span className="text-slate-600">Passenger</span>
                      )}
                    </td>
                    <td className="num">{p._count.assignments}</td>
                    <td><ChevronRight className="size-4 text-slate-300" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {people.length === 300 && <p className="mt-3 text-sm text-slate-500">Showing the first 300. Search to narrow down.</p>}
    </>
  );
}
