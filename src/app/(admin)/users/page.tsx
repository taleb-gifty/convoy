import { KeyRound, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { createUserAction, resetPasswordAction, setUserActive } from "@/server/admin";
import { MessageForm, Submit } from "@/components/forms";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Avatar, PageHeader } from "@/components/ui";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await requireAdmin();
  const users = await db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return (
    <>
      <PageHeader title="Users" description="Admins plan movements. Boarding officers only see the check-in screen." />
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card-flush xl:col-span-2">
          <div className="card-header"><h2 className="h2">Team</h2><span className="text-sm text-slate-500">{users.length}</span></div>
          <ul className="divide-y divide-slate-100">
            {users.map((u) => (
              <li key={u.id} className={`flex flex-wrap items-center gap-3 px-5 py-3 ${u.active ? "" : "opacity-60"}`}>
                <Avatar name={u.name} />
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-ink">{u.name}{u.id === me.id && <span className="ml-1.5 text-xs font-normal text-slate-500">(you)</span>}</div>
                  <div className="truncate text-sm text-slate-500">{u.email}</div>
                </div>
                <span className={`badge ${u.role === "ADMIN" ? "bg-brand-50 text-brand-700 ring-brand-200" : "bg-slate-100 text-slate-700 ring-slate-200"}`}>{u.role === "ADMIN" ? "Admin" : "Boarding officer"}</span>
                {!u.active && <span className="badge bg-red-50 text-red-700 ring-red-200">Disabled</span>}
                <div className="flex gap-1.5">
                  <details className="relative">
                    <summary className="btn btn-sm cursor-pointer list-none"><KeyRound />Password</summary>
                    <MessageForm action={resetPasswordAction} className="popover absolute right-0 z-30 mt-2 grid w-72 gap-3">
                      <input type="hidden" name="id" value={u.id} />
                      <div className="text-sm font-semibold text-ink">New password for {u.name}</div>
                      <input className="input" name="password" type="password" minLength={10} placeholder="10+ characters" required autoComplete="new-password" aria-label="New password" />
                      <Submit>Set password</Submit>
                    </MessageForm>
                  </details>
                  {u.id !== me.id && (
                    <form action={setUserActive}>
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="active" value={String(!u.active)} />
                      {u.active ? (
                        <ConfirmButton className="btn btn-sm" title={`Disable ${u.name}?`} body="They can no longer sign in. You can enable them again later." confirmLabel="Disable">Disable</ConfirmButton>
                      ) : (
                        <Submit className="btn btn-sm">Enable</Submit>
                      )}
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="card h-fit">
          <div className="mb-4 flex items-center gap-2"><UserPlus className="size-5 text-brand-600" /><h2 className="h2">Add a user</h2></div>
          <MessageForm action={createUserAction} className="grid gap-3">
            <label className="label">Name<input className="input" name="name" required /></label>
            <label className="label">Email<input className="input" name="email" type="email" required /></label>
            <label className="label">Role
              <select className="input" name="role" defaultValue="OFFICER">
                <option value="OFFICER">Boarding officer</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
            <label className="label">Password<input className="input" name="password" type="password" minLength={10} placeholder="10+ characters" required autoComplete="new-password" /></label>
            <Submit className="btn btn-primary mt-1">Add user</Submit>
          </MessageForm>
        </div>
      </div>
    </>
  );
}
