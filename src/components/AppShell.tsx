"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ChartColumnIncreasing,
  Bus,
  ClipboardCheck,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Route as RouteIcon,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { logoutAction } from "@/server/admin";
import { Avatar } from "./ui";
import { ThemeToggle } from "./ThemeToggle";

type Item = { href: string; label: string; icon: LucideIcon; badge?: number; full?: boolean };

export function AppShell({
  user,
  drafts,
  children,
}: {
  user: { name: string; email: string };
  drafts: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // Close the mobile menu whenever the page changes.
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) {
    setLastPath(path);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const groups: { title?: string; items: Item[] }[] = [
    { items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
    {
      title: "Planning",
      items: [
        { href: "/movements", label: "Movements", icon: RouteIcon, badge: drafts },
        { href: "/files", label: "Passenger files", icon: FileSpreadsheet },
        { href: "/vehicles", label: "Vehicles", icon: Bus },
      ],
    },
    { title: "On the day", items: [{ href: "/checkin", label: "Check-in", icon: ClipboardCheck, full: true }] },
    {
      title: "Records",
      items: [
        { href: "/statistics", label: "Statistics", icon: ChartColumnIncreasing },
        { href: "/reports", label: "Reports", icon: BarChart3 },
        { href: "/people", label: "People", icon: Users },
      ],
    },
    {
      title: "Settings",
      items: [
        { href: "/cities", label: "Cities", icon: MapPin },
        { href: "/users", label: "Users", icon: UserCog },
        { href: "/audit", label: "Audit log", icon: History },
      ],
    },
  ];

  const nav = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <Link href="/" className="block" aria-label="Convoy home">
          <Image src="/brand/un-logo.png" alt="United Nations" width={727} height={232} priority className="logo-adaptive h-9 w-auto" />
          <div className="mt-2.5 flex items-center gap-2">
            <span className="text-[15px] font-bold tracking-tight text-ink">Convoy</span>
            <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-brand-700 uppercase">Movements</span>
          </div>
        </Link>
        <button className="btn btn-ghost btn-icon lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)}>
          <X />
        </button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2" aria-label="Main">
        {groups.map((g, i) => (
          <div key={i}>
            {g.title && <div className="eyebrow mb-1.5 px-3">{g.title}</div>}
            <ul className="space-y-0.5">
              {g.items.map((it) => {
                const active = it.href === "/" ? path === "/" : path.startsWith(it.href);
                const cls = `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100 hover:text-ink"
                }`;
                const inner = (
                  <>
                    <it.icon className={`size-[18px] ${active ? "text-brand-600" : "text-slate-400 group-hover:text-slate-600"}`} />
                    <span className="flex-1">{it.label}</span>
                    {!!it.badge && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums group-hover:bg-surface" title={`${it.badge} draft`}>
                        {it.badge}
                      </span>
                    )}
                  </>
                );
                return (
                  <li key={it.href}>
                    {it.full ? (
                      // Full page load: the check-in app keeps its own offline cache.
                      <a href={it.href} className={cls}>{inner}</a>
                    ) : (
                      <Link href={it.href} className={cls} aria-current={active ? "page" : undefined}>{inner}</Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-100 p-3">
        <div className="px-1 pb-2"><ThemeToggle /></div>
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name={user.name} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink">{user.name}</div>
            <div className="truncate text-xs text-slate-500">{user.email}</div>
          </div>
          <form action={logoutAction}>
            <button className="btn btn-ghost btn-icon btn-sm text-slate-500" aria-label="Sign out" title="Sign out">
              <LogOut />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-full flex-1">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200 bg-surface lg:block">{nav}</aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="animate-fade absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="animate-drawer absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-2xl">{nav}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-surface/90 px-4 backdrop-blur lg:hidden">
          <button className="btn btn-ghost btn-icon -ml-2" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Menu className="size-5!" />
          </button>
          <Link href="/" className="flex items-center gap-2">
            <Image src="/brand/un-emblem.png" alt="" width={267} height={232} className="h-7 w-auto" />
            <span className="font-bold tracking-tight text-ink">Convoy</span>
          </Link>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
