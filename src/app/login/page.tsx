import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { loginAction, setupFirstAdmin } from "@/server/admin";
import { MessageForm, Submit } from "@/components/forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  const user = await getUser();
  if (user) redirect(user.role === "OFFICER" ? "/checkin" : "/");
  const firstRun = (await db.user.count()) === 0;

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="card w-full max-w-sm">
        <h1 className="h1 mb-1">Convoy</h1>
        {firstRun ? (
          <>
            <p className="muted mb-4">First-time setup: create the first admin account.</p>
            <MessageForm action={setupFirstAdmin} className="space-y-3">
              <div>
                <label className="label" htmlFor="name">Name</label>
                <input className="input" id="name" name="name" required />
              </div>
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input className="input" id="email" name="email" type="email" required autoComplete="username" />
              </div>
              <div>
                <label className="label" htmlFor="password">Password (10+ characters)</label>
                <input className="input" id="password" name="password" type="password" minLength={10} required autoComplete="new-password" />
              </div>
              <Submit className="btn btn-primary w-full">Create admin</Submit>
            </MessageForm>
          </>
        ) : (
          <>
            <p className="muted mb-4">Sign in to continue.</p>
            <MessageForm action={loginAction} className="space-y-3">
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input className="input" id="email" name="email" type="email" required autoComplete="username" />
              </div>
              <div>
                <label className="label" htmlFor="password">Password</label>
                <input className="input" id="password" name="password" type="password" required autoComplete="current-password" />
              </div>
              <Submit className="btn btn-primary w-full">Sign in</Submit>
            </MessageForm>
          </>
        )}
      </div>
    </main>
  );
}
