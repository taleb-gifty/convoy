import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logoutAction } from "@/server/admin";
import { NavLinks } from "@/components/NavLinks";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <>
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-2">
          <Link href="/" className="font-semibold text-brand-900">Convoy</Link>
          <NavLinks />
          <div className="ml-auto flex items-center gap-3 text-sm text-slate-600">
            <span>{user.name}</span>
            <form action={logoutAction}>
              <button className="btn btn-sm">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 p-4">{children}</main>
    </>
  );
}
