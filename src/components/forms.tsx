"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

export function Spinner({ className = "size-4" }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden />;
}

export function Submit({
  children,
  className = "btn btn-primary",
  pendingText,
  name,
  value,
}: {
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value}>
      {pending ? (
        <>
          <Spinner />
          {pendingText ?? "Working…"}
        </>
      ) : (
        children
      )}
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
  const ok = msg && (successPrefix ?? ["Saved", "Created", "Password reset", "Added"]).some((p) => msg.startsWith(p));
  return (
    <form action={formAction} className={className}>
      {children}
      {msg && (
        <p
          className={`col-span-full mt-1 flex items-start gap-1.5 text-sm ${ok ? "text-emerald-700" : "text-red-700"}`}
          role="status"
        >
          {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <XCircle className="mt-0.5 size-4 shrink-0" />}
          {msg}
        </p>
      )}
    </form>
  );
}
