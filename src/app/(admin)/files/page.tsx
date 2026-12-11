import Link from "next/link";
import { FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { prettyDate, prettyDateTime } from "@/lib/format";
import { deletePassengerFile } from "@/server/passengers";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EmptyState, PageHeader } from "@/components/ui";
import { PassengerUpload } from "./PassengerUpload";

export const metadata = { title: "Passenger files" };

export default async function FilesPage() {
  const files = await db.passengerFile.findMany({
    include: { _count: { select: { rows: true, movements: true } } },
    orderBy: [{ movementDate: "desc" }, { uploadedAt: "desc" }],
    take: 200,
  });

  return (
    <>
      <PageHeader title="Passenger files" description="One dated list per trip day. A file can be used for several movements, such as the morning trip and the evening return." />
      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-2"><PassengerUpload /></div>
        <div className="card-flush xl:col-span-3">
          <div className="card-header">
            <h2 className="h2">Uploaded files</h2>
            <span className="text-sm text-slate-500">{files.length}</span>
          </div>
          {files.length === 0 ? (
            <EmptyState icon={FileSpreadsheet} title="No files yet">Upload the first passenger list to get started.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr><th>Movement date</th><th className="num">Passengers</th><th className="num">Used</th><th /></tr>
                </thead>
                <tbody>
                  {files.map((f) => (
                    <tr key={f.id}>
                      <td>
                        <div className="font-semibold text-ink">{prettyDate(f.movementDate)}</div>
                        <div className="font-mono text-xs text-slate-500" title={`Uploaded ${prettyDateTime(f.uploadedAt)}`}>{f.filename}</div>
                      </td>
                      <td className="num">{f._count.rows}</td>
                      <td className="num">{f._count.movements ? `${f._count.movements}×` : <span className="text-slate-400">No</span>}</td>
                      <td>
                        <div className="flex justify-end gap-1.5">
                          <Link href={`/movements/new?file=${f.id}`} className="btn btn-sm"><Plus />Movement</Link>
                          {f._count.movements === 0 && (
                            <form action={deletePassengerFile}>
                              <input type="hidden" name="id" value={f.id} />
                              <ConfirmButton className="btn btn-sm btn-danger btn-icon w-8" ariaLabel={`Delete ${f.filename}`} title={`Delete ${f.filename}?`} body="The file and its passenger list are removed. People already in the system are kept." confirmLabel="Delete file">
                                <Trash2 />
                              </ConfirmButton>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
