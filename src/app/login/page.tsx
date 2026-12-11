import Image from "next/image";
import { redirect } from "next/navigation";
import { Armchair, ClipboardCheck, FileSpreadsheet, LogIn, ShieldCheck } from "lucide-react";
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
    <main className="grid flex-1 lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-[#009edb] via-[#0077b6] to-[#00507c] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/un-emblem.png" alt="" className="pointer-events-none absolute -right-24 -bottom-24 w-[34rem] opacity-[0.1] brightness-0 invert" />
        <div className="relative flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/un-emblem.png" alt="" className="h-10 w-auto brightness-0 invert" />
          <span className="text-lg font-bold tracking-tight">Convoy</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl leading-tight font-bold tracking-tight">Safe, organised movements between cities.</h2>
          <p className="mt-4 text-lg text-brand-50/90">Plan the fleet, seat every passenger and check everyone in on the day, even without a connection.</p>
          <ul className="mt-8 space-y-3 text-brand-50">
            {[
              [FileSpreadsheet, "Upload the passenger list, get seating in seconds"],
              [Armchair, "Adjust seats by drag and drop"],
              [ClipboardCheck, "Offline boarding check-in on any phone"],
            ].map(([Icon, text]) => {
              const I = Icon as typeof LogIn;
              return (
                <li key={text as string} className="flex items-center gap-3">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20"><I className="size-4" /></span>
                  {text as string}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative text-sm text-brand-100/80">United Nations</p>
      </section>

      <section className="flex items-center justify-center bg-surface px-6 py-12">
        <div className="w-full max-w-sm">
          <Image src="/brand/un-logo.png" alt="United Nations" width={727} height={232} priority className="logo-adaptive h-12 w-auto" />
          <h1 className="mt-8 text-2xl font-bold tracking-tight text-ink">{firstRun ? "Set up Convoy" : "Sign in to Convoy"}</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            {firstRun ? "Create the first admin account. You can add other people afterwards." : "Welcome back. Enter your details to continue."}
          </p>

          {firstRun ? (
            <MessageForm action={setupFirstAdmin} className="mt-8 space-y-4">
              <div>
                <label className="label" htmlFor="name">Full name</label>
                <input className="input h-10" id="name" name="name" required autoComplete="name" />
              </div>
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input className="input h-10" id="email" name="email" type="email" required autoComplete="username" />
              </div>
              <div>
                <label className="label" htmlFor="password">Password</label>
                <input className="input h-10" id="password" name="password" type="password" minLength={10} required autoComplete="new-password" />
                <p className="field-hint">At least 10 characters.</p>
              </div>
              <Submit className="btn btn-primary btn-lg w-full" pendingText="Creating account…"><ShieldCheck />Create admin account</Submit>
            </MessageForm>
          ) : (
            <MessageForm action={loginAction} className="mt-8 space-y-4">
              <div>
                <label className="label" htmlFor="email">Email</label>
                <input className="input h-10" id="email" name="email" type="email" required autoComplete="username" autoFocus />
              </div>
              <div>
                <label className="label" htmlFor="password">Password</label>
                <input className="input h-10" id="password" name="password" type="password" required autoComplete="current-password" />
              </div>
              <Submit className="btn btn-primary btn-lg w-full" pendingText="Signing in…"><LogIn />Sign in</Submit>
            </MessageForm>
          )}
          <p className="mt-10 text-xs text-slate-400">Forgot your password? Ask a Convoy admin to reset it.</p>
        </div>
      </section>
    </main>
  );
}
