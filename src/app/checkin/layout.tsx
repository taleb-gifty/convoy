import Image from "next/image";
import Link from "next/link";
import { LayoutDashboard, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/server/admin";
import { Avatar } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";
import { RegisterSW } from "./RegisterSW";

export default async function CheckinLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <RegisterSW />
      <header className="sticky top-0 z-20 h-14 border-b border-slate-200 bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-3xl items-center gap-3 px-4">
          {/* Plain link on purpose: full page loads keep the offline cache fresh. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/checkin" className="flex items-center gap-2.5">
            <Image src="/brand/un-emblem.png" alt="United Nations" width={267} height={232} className="h-8 w-auto" priority />
            <span className="leading-tight">
              <span className="block text-[15px] font-bold tracking-tight text-ink">Convoy</span>
              <span className="block text-[11px] font-medium whitespace-nowrap text-brand-600">Boarding check-in</span>
            </span>
          </a>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle compact />
            {user.role === "ADMIN" && (
              <Link href="/" className="btn btn-ghost btn-sm text-slate-600"><LayoutDashboard /><span className="hidden sm:inline">Admin</span></Link>
            )}
            <span className="hidden items-center gap-2 px-2 text-sm font-medium text-slate-700 sm:flex"><Avatar name={user.name} size="sm" />{user.name}</span>
            <form action={logoutAction}>
              <button className="btn btn-ghost btn-icon btn-sm text-slate-500" aria-label="Sign out" title="Sign out"><LogOut /></button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-3 py-4 sm:px-4 sm:py-6">{children}</main>
    </>
  );
}
