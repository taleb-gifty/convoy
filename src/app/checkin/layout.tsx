import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/server/admin";
import { RegisterSW } from "./RegisterSW";

export default async function CheckinLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <RegisterSW />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2">
          {/* Plain link on purpose: full page loads keep the offline cache fresh. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/checkin" className="font-semibold text-brand-900">Convoy check-in</a>
          {user.role === "ADMIN" && <Link href="/" className="text-sm text-slate-600 hover:underline">Admin</Link>}
          <div className="ml-auto flex items-center gap-2 text-sm text-slate-600">
            <span className="hidden sm:inline">{user.name}</span>
            <form action={logoutAction}>
              <button className="btn btn-sm">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 p-3 sm:p-4">{children}</main>
    </>
  );
}
