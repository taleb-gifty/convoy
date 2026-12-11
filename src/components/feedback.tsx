"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";

/*
 * App-wide toasts and confirmation dialogs, callable from anywhere:
 *   toast("Saved")            toast("Not allowed", "error")
 *   if (await confirmDialog({ title: "Delete?", danger: true })) …
 * <FeedbackHost /> (in the root layout) renders them.
 */

type Tone = "success" | "error" | "info";
type Toast = { id: number; text: string; tone: Tone };
type Confirm = {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  resolve: (ok: boolean) => void;
};

let toasts: Toast[] = [];
let pendingConfirm: Confirm | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const serverSnapshot = { toasts: [] as Toast[], confirm: null as Confirm | null };
let snapshot = serverSnapshot;
const emit = () => {
  snapshot = { toasts, confirm: pendingConfirm };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function toast(text: string, tone: Tone = "success") {
  const id = nextId++;
  toasts = [...toasts.slice(-3), { id, text, tone }];
  emit();
  setTimeout(() => dismiss(id), tone === "error" ? 7000 : 4000);
}

function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function confirmDialog(opts: Omit<Confirm, "resolve">): Promise<boolean> {
  // No host on the page (e.g. during tests): fall back to the browser dialog.
  if (listeners.size === 0) return Promise.resolve(window.confirm([opts.title, opts.body].filter(Boolean).join("\n\n")));
  return new Promise((resolve) => {
    pendingConfirm?.resolve(false);
    pendingConfirm = { ...opts, resolve };
    emit();
  });
}

function answer(ok: boolean) {
  pendingConfirm?.resolve(ok);
  pendingConfirm = null;
  emit();
}

const TONE = {
  success: { icon: CheckCircle2, cls: "text-emerald-600" },
  error: { icon: XCircle, cls: "text-red-600" },
  info: { icon: Info, cls: "text-brand-600" },
};

export function FeedbackHost() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  return <HostView toasts={state.toasts} confirm={state.confirm} />;
}

function HostView({ toasts: list, confirm }: { toasts: Toast[]; confirm: Confirm | null }) {
  return (
    <>
      <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end">
        {list.map((t) => {
          const { icon: Icon, cls } = TONE[t.tone];
          return (
            <div key={t.id} role="status" className="animate-toast pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-slate-200 bg-surface p-3.5 text-sm shadow-lg ring-1 ring-black/5">
              <Icon className={`mt-0.5 size-5 shrink-0 ${cls}`} />
              <p className="flex-1 text-slate-800">{t.text}</p>
              <button aria-label="Dismiss" className="text-slate-400 hover:text-slate-700" onClick={() => dismiss(t.id)}>
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
      {confirm && <ConfirmView c={confirm} />}
    </>
  );
}

function ConfirmView({ c }: { c: Confirm }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        answer(false);
      }}
      onClick={(e) => e.target === ref.current && answer(false)}
      className="animate-fade m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl bg-surface p-0 shadow-2xl"
    >
      <div className="flex gap-4 p-6">
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-full ${c.danger ? "bg-red-50 text-red-600" : "bg-brand-50 text-brand-600"}`}>
          {c.danger ? <AlertTriangle className="size-5" /> : <Info className="size-5" />}
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink">{c.title}</h2>
          {c.body && <p className="mt-1.5 text-sm text-slate-600">{c.body}</p>}
        </div>
      </div>
      <div className="flex flex-col-reverse gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50 px-6 py-3.5 sm:flex-row sm:justify-end">
        <button className="btn" onClick={() => answer(false)}>{c.cancelLabel ?? "Cancel"}</button>
        <button autoFocus className={`btn ${c.danger ? "btn-danger-solid" : "btn-primary"}`} onClick={() => answer(true)}>
          {c.confirmLabel ?? "Confirm"}
        </button>
      </div>
    </dialog>
  );
}
