import Link from "next/link";
import { db } from "@/lib/db";
import { prettyDate, prettyDateTime } from "@/lib/format";
import { deletePassengerFile } from "@/server/passengers";
import { Submit } from "@/components/forms";
import { PassengerUpload } from "./PassengerUpload";

export const metadata = { title: "Passenger files" };

export default async function FilesPage() {
  const files = await db.passengerFile.findMany({
    include: { _count: { select: { rows: true, movements: true } } },
    orderBy: [{ movementDate: "desc" }, { uploadedAt: "desc" }],
    take: 200,
  });

  return (
    <div className="space-y-6">
      <h1 className="h1">Passenger files</h1>
      <PassengerUpload />
      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead>
            <tr><th>Movement date</th><th>File</th><th className="num">Passengers</th><th>Uploaded</th><th className="num">Movements</th><th></th></tr>
          </thead>
          <tbody>
            {files.length === 0 && <tr><td colSpan={6} className="muted">No files yet.</td></tr>}
            {files.map((f) => (
              <tr key={f.id}>
                <td>{prettyDate(f.movementDate)}</td>
                <td className="font-mono text-xs">{f.filename}</td>
                <td className="num">{f._count.rows}</td>
                <td>{prettyDateTime(f.uploadedAt)}</td>
                <td className="num">{f._count.movements}</td>
                <td className="whitespace-nowrap">
                  <Link href={`/movements/new?file=${f.id}`} className="btn btn-sm">New movement</Link>{" "}
                  {f._count.movements === 0 && (
                    <form action={deletePassengerFile} className="inline">
                      <input type="hidden" name="id" value={f.id} />
                      <Submit className="btn btn-sm btn-danger">Delete</Submit>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
