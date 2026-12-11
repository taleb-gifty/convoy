"use client";

import { useFormStatus } from "react-dom";
import { confirmDialog } from "./feedback";
import { Spinner } from "./forms";

/** Submit button that asks for confirmation (in-app dialog) before submitting its form. */
export function ConfirmButton({
  children,
  className = "btn btn-danger",
  title,
  body,
  confirmLabel,
  danger = true,
  ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  title: string;
  body?: string;
  confirmLabel?: string;
  danger?: boolean;
  ariaLabel?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={pending}
      aria-label={ariaLabel}
      onClick={async (e) => {
        const form = e.currentTarget.form;
        e.preventDefault();
        if (await confirmDialog({ title, body, confirmLabel, danger })) form?.requestSubmit();
      }}
    >
      {pending ? <Spinner /> : children}
    </button>
  );
}
