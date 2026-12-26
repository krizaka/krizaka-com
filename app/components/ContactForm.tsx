"use client";

/* Contact form → POST /api/contact (lib/contact.ts validates and delivers).
   Three short steps on one screen: what it is about, who to answer, the message. Fields are checked when they are left, with the
   same rules as the server. The message leaves only after a code mailed to the address comes back (POST /api/contact/verify). */

import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Alert } from "@krizaka/ui/alert";
import { Button } from "@krizaka/ui/button";
import { Field, Input, Select, Textarea } from "@krizaka/ui/field";
import { RadioGroup } from "@krizaka/ui/radio-group";
import { format } from "@krizaka/i18n";
import { presetFromQuery } from "@/lib/contact-products";
import {
  CONTACT_KINDS,
  CONTACT_MESSAGE_MAX,
  CONTACT_PRODUCTS,
  CONTACT_TIMELINES,
  cleanSource,
  isValidContactField,
  type ContactField as FieldName,
  type ContactKind,
  type ContactPreset,
} from "@/lib/contact";
import { isWholeCode, startRefusal, verifyRefusal } from "@/lib/contact-refusals";
import CaptchaWidget, { CAPTCHA_SITE_KEY } from "./CaptchaWidget";
import ContactField from "./ContactField";
import { useI18n } from "./I18nProvider";

type Status = "idle" | "sending" | "sent";
/** The fields a visitor must fill, in the order of the page. */
const ASKED = ["name", "email", "message"] as const satisfies readonly FieldName[];
type Asked = (typeof ASKED)[number];

const EMPTY = { name: "", email: "", company: "", message: "", timeline: "" };
const NO_PRESET: ContactPreset = { kind: null, product: null };

const FORM = "grid min-w-0 gap-10";
const STEP = "m-0 min-w-0 border-0 p-0";
const LEGEND = "mb-4 p-0 font-display text-title-md text-fg";
const HEADING = "mt-0 mb-4 font-display text-title-md text-fg";
const ROWS = "gap-0 divide-y divide-border-default border-y border-border-default";

const postJson = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** A link to this page may carry ?topic=<kind>&product=<product>&source=<page>: the kind and the product are chosen from it, old names
    included (lib/contact-kinds.ts). The static page holds the whole form, on its first kind and closed, until the address is read. */
export default function ContactForm() {
  return (
    <Suspense fallback={<Form live={false} preset={NO_PRESET} source={null} />}>
      <FromUrl />
    </Suspense>
  );
}

function FromUrl() {
  const params = useSearchParams();
  const source = cleanSource(params.get("source"));
  const preset = presetFromQuery({ topic: params.get("topic"), product: params.get("product"), source });
  return <Form live key={`${preset.kind}-${preset.product}-${source}`} preset={preset} source={source} />;
}

/** Step two: the code mailed to the address. A wrong code stays here (with the tries left); a destroyed or expired one sends the
    visitor back. */
function CodeStep({
  challengeId,
  email,
  onVerified,
  onBack,
}: Readonly<{
  challengeId: string;
  email: string;
  onVerified: () => void;
  onBack: () => void;
}>) {
  const { t } = useI18n();
  const c = t.site.contactForm;
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    codeRef.current?.focus();
  }, []);

  const refuse = (text: string) => {
    setError(text);
    setBusy(false);
    codeRef.current?.focus();
  };

  async function verify() {
    const res = await postJson("/api/contact/verify", { challengeId, email, code });
    if (res.ok) return onVerified();
    const body = (await res.json().catch(() => ({}))) as { error?: string; attemptsLeft?: number };
    if (body.error === "contact.code_invalid") setCode("");
    refuse(verifyRefusal(c.errors, body.error, body.attemptsLeft));
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isWholeCode(code)) {
      refuse(c.errors.code_short);
      return;
    }
    setBusy(true);
    setError(null);
    verify().catch(() => refuse(c.errors.other));
  }

  return (
    <form aria-labelledby="cf-verify" className="grid min-w-0 content-start gap-6" onSubmit={submit} noValidate>
      <div>
        <h2 id="cf-verify" className={HEADING}>
          {c.verifyTitle}
        </h2>
        <p className="m-0 max-w-[58ch] text-body-md text-fg-secondary">{format(c.verifyBody, { email })}</p>
      </div>
      <ContactField id="cf-code" label={c.codeLabel} error={error} className="max-w-96">
        {(control) => (
          <Input
            {...control}
            ref={codeRef}
            className="scroll-mt-72"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={12}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        )}
      </ContactField>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" size="lg" loading={busy}>
          {busy ? c.verifying : c.verifyButton}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={onBack}>
          {c.verifyBack}
        </Button>
      </div>
    </form>
  );
}

/** The last screen: the message is with the team. It takes the focus, so it is read out. */
function Sent({ name, email, onAnother }: Readonly<{ name: string; email: string; onAnother: () => void }>) {
  const { t } = useI18n();
  const c = t.site.contactForm;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div className="grid min-w-0 content-start justify-items-start gap-6">
      <Alert ref={ref} tabIndex={-1} tone="success" title={c.sentTitle} className="scroll-mt-32 outline-hidden">
        {format(c.sentBody, { name, email })}
      </Alert>
      <Button type="button" variant="outline" onClick={onAnother}>
        {c.another}
      </Button>
    </div>
  );
}

/** The controls of the form. Until its script is there it cannot send: the browser would put what was typed in the page's address.
    They wait in a disabled fieldset, so nobody types in a form about to be drawn again, with a word for a page without JavaScript. */
function Controls({ live, children }: Readonly<{ live: boolean; children: ReactNode }>) {
  const { t } = useI18n();
  if (live) {
    return children;
  }
  return (
    <>
      <noscript>
        <Alert tone="warning">{t.site.contactForm.needsScript}</Alert>
      </noscript>
      <fieldset disabled className="contents">
        {children}
      </fieldset>
    </>
  );
}

function Form({
  live,
  preset,
  source,
}: Readonly<{
  /** Whether the script runs: the static page draws the form closed. */
  live: boolean;
  preset: ContactPreset;
  source: string | null;
}>) {
  const { t, locale } = useI18n();
  const c = t.site.contactForm;
  const [kind, setKind] = useState<ContactKind>(preset.kind ?? CONTACT_KINDS[0]);
  const [product, setProduct] = useState<string>(preset.product ?? "");
  const [values, setValues] = useState(EMPTY);
  const [touched, setTouched] = useState<Partial<Record<Asked, boolean>>>({});
  const [status, setStatus] = useState<Status>("idle");
  const [refusal, setRefusal] = useState<{ text: string; field?: string } | null>(null);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaNonce, setCaptchaNonce] = useState(0);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  /** The field that takes the focus when the visitor comes back to the form. */
  const backTo = useRef<Asked | null>(null);

  const focusOn = (field: Asked) => formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus();

  useEffect(() => {
    if (challengeId || status === "sent" || !backTo.current) {
      return;
    }
    focusOn(backTo.current);
    backTo.current = null;
  }, [challengeId, status]);

  const errorOf = (field: Asked) =>
    (touched[field] && !isValidContactField(field, values[field])) || refusal?.field === field
      ? c.fieldErrors[field]
      : null;
  /** The name, the value and the events of a text field. */
  const bind = (name: keyof typeof EMPTY) => ({
    name,
    value: values[name],
    onChange: (e: { target: { value: string } }) => setValues((all) => ({ ...all, [name]: e.target.value })),
  });
  const asked = (name: Asked) => ({
    ...bind(name),
    required: true,
    onBlur: () => setTouched((all) => ({ ...all, [name]: true })),
  });

  const refuse = (text: string, field?: string) => {
    setStatus("idle");
    setRefusal({ text, field });
  };

  async function send(website: string) {
    const res = await postJson("/api/contact", {
      ...values,
      kind,
      product,
      website,
      locale,
      source,
      captchaToken: captcha,
    });
    const body = (await res.json().catch(() => ({}))) as { challengeId?: string; error?: string; field?: string };
    // Verify first: the message waits on the server until the code mailed to the address comes back.
    if (res.ok && body.challengeId) {
      setStatus("idle");
      setChallengeId(body.challengeId);
      return;
    }
    refuse(startRefusal(c.errors, body.error), body.field);
  }

  /** A human check serves once: whatever the answer was, the next send needs a new one. */
  const renewCaptcha = () => {
    setCaptcha(null);
    setCaptchaNonce((n) => n + 1);
  };

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (status === "sending") {
      return;
    }
    setTouched({ name: true, email: true, message: true });
    const wrong = ASKED.find((field) => !isValidContactField(field, values[field]));
    if (wrong) {
      focusOn(wrong);
      return;
    }
    if (CAPTCHA_SITE_KEY && !captcha) {
      refuse(c.errors.captcha_failed);
      return;
    }
    const website = (new FormData(e.currentTarget).get("website") as string) ?? "";
    setStatus("sending");
    setRefusal(null);
    send(website)
      .catch(() => refuse(c.errors.other))
      .finally(renewCaptcha);
  }

  const reset = () => {
    backTo.current = "name";
    setValues(EMPTY);
    setTouched({});
    setStatus("idle");
  };

  if (status === "sent")
    return <Sent name={values.name.trim().split(/\s+/)[0]} email={values.email.trim()} onAnother={reset} />;

  if (challengeId)
    return (
      <CodeStep
        challengeId={challengeId}
        email={values.email.trim()}
        onVerified={() => {
          setChallengeId(null);
          setStatus("sent");
        }}
        onBack={() => {
          backTo.current = "email";
          setChallengeId(null);
        }}
      />
    );

  const optional = (label: string) => `${label} (${c.optional})`;
  const count = values.message.length;

  return (
    <form
      ref={formRef}
      method="post"
      aria-label={t.site.contactPage.form}
      className={FORM}
      onSubmit={onSubmit}
      noValidate
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) formRef.current?.requestSubmit();
      }}
    >
      <Controls live={live}>
        <fieldset className={STEP}>
          <legend className={LEGEND}>{c.stepTopic}</legend>
          <RadioGroup.Root
            name="kind"
            label={c.stepTopic}
            value={kind}
            onValueChange={(value) => setKind(value as ContactKind)}
            className={ROWS}
          >
            {CONTACT_KINDS.map((id) => (
              <RadioGroup.Item key={id} value={id} className="min-h-11 w-full items-start gap-3 py-3">
                <span className="block text-body-md text-fg">{c.topics[id]}</span>
                <span className="block text-body-sm text-fg-secondary">{c.topicHints[id]}</span>
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
          <ContactField id="cf-product" label={c.stepProduct} className="mt-6 max-w-96">
            {(control) => (
              <Select {...control} name="product" value={product} onChange={(e) => setProduct(e.target.value)}>
                <option value="">{c.products.none}</option>
                {CONTACT_PRODUCTS.map((id) => (
                  <option key={id} value={id}>
                    {c.products[id]}
                  </option>
                ))}
              </Select>
            )}
          </ContactField>
        </fieldset>

        <fieldset className={STEP}>
          <legend className={LEGEND}>{c.stepDetails}</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <ContactField id="cf-name" label={c.name} error={errorOf("name")}>
              {(control) => <Input {...control} {...asked("name")} maxLength={120} autoComplete="name" />}
            </ContactField>
            <ContactField id="cf-email" label={c.email} error={errorOf("email")} describedBy="cf-privacy">
              {(control) => (
                <Input
                  {...control}
                  {...asked("email")}
                  type="email"
                  inputMode="email"
                  maxLength={200}
                  autoComplete="email"
                />
              )}
            </ContactField>
            <ContactField id="cf-company" label={optional(c.company)} className="sm:col-span-2">
              {(control) => <Input {...control} {...bind("company")} maxLength={160} autoComplete="organization" />}
            </ContactField>
          </div>
          <Field.Hint id="cf-privacy" className="mt-3">
            {c.privacy}
          </Field.Hint>
        </fieldset>

        <fieldset className={STEP}>
          <legend className={LEGEND}>{c.stepMessage}</legend>
          <div className="grid gap-5">
            <ContactField id="cf-timeline" label={optional(c.timeline)} className="max-w-96">
              {(control) => (
                <Select {...control} {...bind("timeline")}>
                  <option value="">{c.choose}</option>
                  {CONTACT_TIMELINES.map((id) => (
                    <option key={id} value={id}>
                      {c.timelines[id]}
                    </option>
                  ))}
                </Select>
              )}
            </ContactField>
            <ContactField
              id="cf-message"
              label={c.message}
              error={errorOf("message")}
              hint={format(c.counter, {
                count: count.toLocaleString(locale),
                max: CONTACT_MESSAGE_MAX.toLocaleString(locale),
              })}
            >
              {(control) => (
                <Textarea
                  {...control}
                  {...asked("message")}
                  rows={7}
                  maxLength={CONTACT_MESSAGE_MAX}
                  placeholder={c.placeholders[kind]}
                />
              )}
            </ContactField>
          </div>
        </fieldset>

        {/* Honeypot: hidden from people and assistive technology, filled by bots. */}
        <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />

        <CaptchaWidget key={captchaNonce} label={c.captchaLabel} language={locale} onToken={setCaptcha} />

        <div className="grid justify-items-start gap-4">
          {refusal && <Alert tone="danger">{refusal.text}</Alert>}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            aria-keyshortcuts="Control+Enter Meta+Enter"
            loading={status === "sending"}
            status={refusal ? "error" : null}
          >
            {status === "sending" ? c.sending : c.send}
          </Button>
        </div>
      </Controls>
    </form>
  );
}
