/* What the contact form says when a send is refused: the answers of POST /api/contact and /api/contact/verify, in the reader's
   words (`site.contactForm.errors`). An answer nobody knows reads « other ». */

import { format } from "@krizaka/i18n";

type Words = Readonly<Record<string, string>>;

/** The visible words of a refusal of POST /api/contact. */
export function startRefusal(errors: Words, error: string | undefined): string {
  const byCode: Words = {
    invalid: errors.invalid,
    rate_limited: errors.rate_limited,
    "contact.captcha_failed": errors.captcha_failed,
    code_mail_failed: errors.code_mail_failed,
  };
  return byCode[error ?? ""] ?? errors.other;
}

/** The visible words of a refusal of POST /api/contact/verify, `{left}` filled with the tries left. */
export function verifyRefusal(errors: Words, error: string | undefined, left = 0): string {
  const byCode: Words = {
    "contact.code_invalid": errors.code_invalid,
    "contact.code_expired": errors.code_expired,
    "contact.code_locked": errors.code_locked,
    "contact.code_unknown": errors.code_unknown,
    // The code is used up before the message leaves: the same code cannot be tried again.
    delivery_failed: errors.delivery_failed,
    rate_limited: errors.rate_limited,
  };
  return format(byCode[error ?? ""] ?? errors.other, { left: String(left) });
}

/** The figures of the code mailed to the visitor (`@krizaka/email-verification`). */
const CODE_LENGTH = 6;

/** Whether a typed code has all its figures, however they are spaced. */
export const isWholeCode = (code: string): boolean => code.replace(/\s/g, "").length >= CODE_LENGTH;
