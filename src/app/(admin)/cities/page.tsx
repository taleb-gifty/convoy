import { MapPin, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { addCityAction, deleteCityAction } from "@/server/admin";
import { MessageForm, Submit } from "@/components/forms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Cities" };

export default async function CitiesPage() {
  const cities = await db.city.findMany({
    include: { _count: { select: { fromMoves: true, toMoves: true } } },
    orderBy: { name: "asc" },
  });
  return (
    <div className="max-w-2xl">
      <PageHeader title="Cities" description="Places movements start from and go to. A city in use can't be deleted." />
      <div className="card-flush">
        <div className="card-header">
          <MessageForm action={addCityAction} className="flex w-full gap-2">
            <input className="input" name="name" placeholder="Add a city, e.g. Sidon" required aria-label="City name" />
            <Submit><Plus />Add</Submit>
          </MessageForm>
        </div>
        {cities.length === 0 ? (
          <EmptyState icon={MapPin} title="No cities yet">Add at least two to create movements.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {cities.map((c) => {
              const used = c._count.fromMoves + c._count.toMoves;
              return (
                <li key={c.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><MapPin className="size-[18px]" /></div>
                  <div className="flex-1">
                    <div className="font-medium text-ink">{c.name}</div>
                    <div className="text-xs text-slate-500">{used ? `${used} movement${used > 1 ? "s" : ""}` : "Not used yet"}</div>
                  </div>
                  {used === 0 && (
                    <form action={deleteCityAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <ConfirmButton className="btn btn-sm btn-danger btn-icon w-8" ariaLabel={`Delete ${c.name}`} title={`Delete ${c.name}?`} confirmLabel="Delete city"><Trash2 /></ConfirmButton>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
