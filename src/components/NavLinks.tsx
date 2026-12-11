"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/movements", label: "Movements" },
  { href: "/files", label: "Passenger files" },
  { href: "/vehicles", label: "Vehicles" },
  { href: "/people", label: "People" },
  { href: "/reports", label: "Reports" },
  { href: "/checkin", label: "Check-in" },
  { href: "/cities", label: "Cities" },
  { href: "/users", label: "Users" },
  { href: "/audit", label: "Audit log" },
];

export function NavLinks() {
  const path = usePathname();
  return (
    <nav className="flex flex-wrap gap-1">
      {LINKS.map((l) => {
        const active = l.href === "/" ? path === "/" : path.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`rounded-md px-2.5 py-1.5 text-sm ${active ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
