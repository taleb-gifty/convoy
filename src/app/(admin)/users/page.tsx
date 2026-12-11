import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { createUserAction, resetPasswordAction, setUserActive } from "@/server/admin";
import { MessageForm, Submit } from "@/components/forms";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  const me = await requireAdmin();
  const users = await db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return (
    <div className="space-y-6">
      <h1 className="h1">Users</h1>
      <div className="card max-w-xl">
        <h2 className="h2 mb-3">Add a user</h2>
        <MessageForm action={createUserAction} className="grid gap-3 sm:grid-cols-2">
          <label className="label">Name<input className="input" name="name" required /></label>
          <label className="label">Email<input className="input" name="email" type="email" required /></label>
          <label className="label">Role
            <select className="input" name="role" defaultValue="OFFICER">
              <option value="OFFICER">Boarding officer</option>
              <option value="ADMIN">Admin</option>
            </select>
          </label>
          <label className="label">Password (10+ characters)<input className="input" name="password" type="password" minLength={10} required autoComplete="new-password" /></label>
          <div className="sm:col-span-2"><Submit>Add user</Submit></div>
        </MessageForm>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="tbl">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "text-slate-400"}>
                <td>{u.name}{u.id === me.id && <span className="muted"> (you)</span>}</td>
                <td>{u.email}</td>
                <td>{u.role === "ADMIN" ? "Admin" : "Boarding officer"}</td>
                <td>{u.active ? "Active" : "Disabled"}</td>
                <td className="whitespace-nowrap">
                  <details className="inline-block">
                    <summary className="btn btn-sm cursor-pointer list-none">Reset password</summary>
                    <MessageForm action={resetPasswordAction} className="mt-2 flex gap-2">
                      <input type="hidden" name="id" value={u.id} />
                      <input className="input" name="password" type="password" minLength={10} placeholder="New password" required autoComplete="new-password" />
                      <Submit className="btn btn-sm btn-primary">Set</Submit>
                    </MessageForm>
                  </details>{" "}
                  {u.id !== me.id && (
                    <form action={setUserActive} className="inline">
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="active" value={String(!u.active)} />
                      <Submit className="btn btn-sm">{u.active ? "Disable" : "Enable"}</Submit>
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
