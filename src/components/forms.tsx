"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";

export function Submit({ children, className = "btn btn-primary", pendingText }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? (pendingText ?? "Working…") : children}
    </button>
  );
}

/** A form bound to a server action that returns an optional message string. */
export function MessageForm({
  action,
  children,
  className,
  successPrefix,
}: {
  action: (prev: string | null, form: FormData) => Promise<string | null>;
  children: React.ReactNode;
  className?: string;
  /** Messages starting with any of these are shown as success instead of error. */
  successPrefix?: string[];
}) {
  const [msg, formAction] = useActionState(action, null);
  const ok = msg && (successPrefix ?? ["Saved", "Created", "Password reset"]).some((p) => msg.startsWith(p));
  return (
    <form action={formAction} className={className}>
      {children}
      {msg && <p className={`mt-2 text-sm ${ok ? "text-green-700" : "text-red-700"}`} role="status">{msg}</p>}
    </form>
  );
}
