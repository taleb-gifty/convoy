"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemeChoice = "light" | "dark" | "system";
import { THEME_KEY as KEY } from "@/lib/theme";

const listeners = new Set<() => void>();

function read(): ThemeChoice {
  try {
    const t = localStorage.getItem(KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

function apply(choice: ThemeChoice) {
  const dark = choice === "dark" || (choice === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  // Follow the device setting while on "System".
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => read() === "system" && apply("system");
  mq.addEventListener("change", onSystem);
  return () => {
    listeners.delete(fn);
    mq.removeEventListener("change", onSystem);
  };
}

function choose(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {}
  apply(choice);
  listeners.forEach((l) => l());
}

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Light / Dark / System switch. `compact` shows icons only. */
export function ThemeToggle({ compact }: { compact?: boolean }) {
  const current = useSyncExternalStore(subscribe, read, () => "system" as ThemeChoice);
  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-lg border border-slate-200 bg-slate-100/70 p-0.5">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const on = current === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            title={`${label} theme`}
            aria-label={`${label} theme`}
            onClick={() => choose(value)}
            className={`flex h-7 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors ${compact ? "w-7" : "flex-1 px-2.5"} ${
              on ? "bg-surface text-ink shadow-sm" : "text-slate-500 hover:text-ink"
            }`}
          >
            <Icon className="size-3.5" />
            {!compact && label}
          </button>
        );
      })}
    </div>
  );
}

/** Re-applies the saved theme once the page has started, and follows the device while on "System". */
export function ThemeSync() {
  useSyncExternalStore(subscribe, read, () => "system" as ThemeChoice);
  useEffect(() => apply(read()), []);
  return null;
}
