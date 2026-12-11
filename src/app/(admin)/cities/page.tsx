import { db } from "@/lib/db";
import { addCityAction, deleteCityAction } from "@/server/admin";
import { MessageForm, Submit } from "@/components/forms";

export const metadata = { title: "Cities" };

export default async function CitiesPage() {
  const cities = await db.city.findMany({
    include: { _count: { select: { fromMoves: true, toMoves: true } } },
    orderBy: { name: "asc" },
  });
  return (
    <div className="max-w-xl space-y-4">
      <h1 className="h1">Cities</h1>
      <MessageForm action={addCityAction} className="flex gap-2">
        <input className="input" name="name" placeholder="City name" required />
        <Submit>Add</Submit>
      </MessageForm>
      <div className="card p-0">
        <table className="tbl">
          <thead><tr><th>City</th><th className="num">Movements</th><th></th></tr></thead>
          <tbody>
            {cities.map((c) => {
              const used = c._count.fromMoves + c._count.toMoves;
              return (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td className="num">{used}</td>
                  <td className="text-right">
                    {used === 0 && (
                      <form action={deleteCityAction}>
                        <input type="hidden" name="id" value={c.id} />
                        <Submit className="btn btn-sm btn-danger">Delete</Submit>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
