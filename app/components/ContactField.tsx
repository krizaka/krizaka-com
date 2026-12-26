"use client";

import type { ReactNode } from "react";
import { Field } from "@krizaka/ui/field";

/** What a control takes from its field: spread it on `Input`, `Select` or `Textarea`. */
export interface ContactControl {
  id: string;
  invalid: boolean;
  "aria-describedby": string | undefined;
}

/** A field of the contact form: its label, its control, then its error and its hint, both tied to the control. */
export default function ContactField({
  id,
  label,
  error = null,
  hint,
  describedBy,
  className,
  children,
}: Readonly<{
  id: string;
  label: string;
  /** The words of the error, or null when the value is right. */
  error?: string | null;
  hint?: string;
  /** The id of a text elsewhere in the form that describes this field too. */
  describedBy?: string;
  className?: string;
  children: (control: ContactControl) => ReactNode;
}>) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describing = [error && errorId, hint && hintId, describedBy].filter(Boolean).join(" ");
  return (
    <Field.Root className={className}>
      <Field.Label htmlFor={id}>{label}</Field.Label>
      {children({ id, invalid: Boolean(error), "aria-describedby": describing || undefined })}
      {error && (
        <Field.Error id={errorId} role="alert">
          {error}
        </Field.Error>
      )}
      {hint && <Field.Hint id={hintId}>{hint}</Field.Hint>}
    </Field.Root>
  );
}
