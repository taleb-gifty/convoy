import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, Info, XCircle, type LucideIcon } from "lucide-react";

/* Small, server-safe building blocks shared by every page. */

export function PageHeader({
  title,
  description,
  actions,
  crumbs,
  meta,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  crumbs?: { href: string; label: string }[];
  meta?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-1.5 flex items-center gap-1 text-sm text-slate-500">
            {crumbs.map((c) => (
              <span key={c.href} className="flex items-center gap-1">
                <Link href={c.href} className="hover:text-brand-600">{c.label}</Link>
                <ChevronRight className="size-3.5 text-slate-400" />
              </span>
            ))}
          </nav>
        )}
        <h1 className="h1 flex flex-wrap items-center gap-x-3 gap-y-1">{title}</h1>
        {description && <p className="mt-1.5 max-w-3xl text-sm text-slate-500">{description}</p>}
        {meta && <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-500">{meta}</div>}
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = "brand",
  href,
}: {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
  hint?: React.ReactNode;
  tone?: "brand" | "green" | "red" | "amber" | "slate";
  href?: string;
}) {
  const tones = {
    brand: "bg-brand-50 text-brand-600",
    green: "bg-emerald-50 text-emerald-600",
    red: "bg-red-50 text-red-600",
    amber: "bg-amber-50 text-amber-600",
    slate: "bg-slate-100 text-slate-600",
  };
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm font-medium text-slate-500">{label}</div>
        {Icon && (
          <div className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tones[tone]}`}>
            <Icon className="size-[18px]" />
          </div>
        )}
      </div>
      <div className="mt-1 text-3xl font-bold tracking-tight text-ink tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </>
  );
  return href ? (
    <Link href={href} className="card block transition-shadow hover:shadow-md">{body}</Link>
  ) : (
    <div className="card">{body}</div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  children,
  action,
}: {
  icon: LucideIcon;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-600 ring-8 ring-brand-50/50">
        <Icon className="size-6" />
      </div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-500">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const ALERT = {
  info: { icon: Info, cls: "border-brand-200 bg-brand-50 text-brand-900", ic: "text-brand-600" },
  success: { icon: CheckCircle2, cls: "border-emerald-200 bg-emerald-50 text-emerald-900", ic: "text-emerald-600" },
  warning: { icon: AlertTriangle, cls: "border-amber-200 bg-amber-50 text-amber-900", ic: "text-amber-600" },
  error: { icon: XCircle, cls: "border-red-200 bg-red-50 text-red-900", ic: "text-red-600" },
};

export function Alert({
  tone = "info",
  title,
  children,
  action,
  className = "",
}: {
  tone?: keyof typeof ALERT;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  const { icon: Icon, cls, ic } = ALERT[tone];
  return (
    <div className={`flex gap-3 rounded-xl border p-4 text-sm ${cls} ${className}`} role={tone === "error" ? "alert" : "status"}>
      <Icon className={`mt-0.5 size-5 shrink-0 ${ic}`} />
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        {children && <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

export function Progress({ value, max, tone }: { value: number; max: number; tone?: "brand" | "green" | "red" | "amber" }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const auto = value > max ? "red" : value === max && max > 0 ? "green" : "brand";
  const color = { brand: "bg-brand-500", green: "bg-emerald-500", red: "bg-red-500", amber: "bg-amber-500" }[tone ?? auto];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={value} aria-valuemax={max}>
      <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

const AVATAR_TONES = ["bg-brand-100 text-brand-800", "bg-sky-100 text-sky-800", "bg-indigo-100 text-indigo-800", "bg-teal-100 text-teal-800", "bg-cyan-100 text-cyan-800", "bg-slate-200 text-slate-700"];

export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const sz = { sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-11 text-sm" }[size];
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sz} ${AVATAR_TONES[h % AVATAR_TONES.length]}`}>
      {initials}
    </span>
  );
}

/** "Tyre → Beirut" with a proper arrow. */
export function Route({ from, to, className = "" }: { from: string; to: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {from}
      <svg viewBox="0 0 16 16" aria-label="to" className="size-[0.9em] shrink-0 text-slate-400" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 8h11M9 4l4 4-4 4" />
      </svg>
      {to}
    </span>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="h2">{children}</h2>
      {action}
    </div>
  );
}
