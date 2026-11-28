"use client";

/* Contact form → POST /api/contact (lib/contact.ts validates and delivers).
   Three short steps on one screen: what it is about (cards), who to answer, the message.
   Fields are checked when they are left, with the same rules as the server. */

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckIcon,
  ChatIcon,
  FlagIcon,
  ForwardIcon,
  PlayIcon,
  ShieldIcon,
  UsersIcon,
  WarningIcon,
} from "@krizaka/icons";
import { useI18n } from "./I18nProvider";
import { presetFromQuery } from "@/lib/contact-products";
import { format } from "@krizaka/i18n";
import { demoResumeDate } from "@/lib/contact-pause";
import {
  CONTACT_KINDS,
  CONTACT_SEGMENTS,
  asksSegment,
  CONTACT_PRODUCTS,
  CONTACT_TIMELINES,
  CONTACT_MESSAGE_MAX,
  cleanSource,
  isValidContactField,
  type ContactField,
  type ContactKind,
  type ContactPreset,
  type ContactProduct,
  type ContactSegment,
  type ContactTimeline,
} from "@/lib/contact";
import { Button } from "@krizaka/ui/button";
import CaptchaWidget, { CAPTCHA_SITE_KEY } from "./CaptchaWidget";

type Status = "idle" | "sending" | "verify" | "sent" | "error";
type Field = Exclude<ContactField, "company">;

const MESSAGE_MAX = CONTACT_MESSAGE_MAX;

/** The visible words of a refusal of POST /api/contact (an unknown answer reads « other »). */
function startErrorText(errors: Record<string, string>, error: string | undefined): string {
  const byCode: Record<string, string> = {
    invalid: errors.invalid,
    rate_limited: errors.rate_limited,
    "contact.captcha_failed": errors.captcha_failed,
    code_mail_failed: errors.code_mail_failed,
  };
  return byCode[error ?? ""] ?? errors.other;
}

/** The visible words of a refusal of POST /api/contact/verify, `{left}` filled with the tries left. */
function verifyErrorText(errors: Record<string, string>, error: string | undefined, left: number | undefined): string {
  const byCode: Record<string, string> = {
    "contact.code_invalid": errors.code_invalid,
    "contact.code_expired": errors.code_expired,
    "contact.code_locked": errors.code_locked,
    "contact.code_unknown": errors.code_unknown,
    rate_limited: errors.rate_limited,
  };
  return format(byCode[error ?? ""] ?? errors.other, { left: String(left ?? 0) });
}

const KIND_ICON = {
  support: ChatIcon,
  business: UsersIcon,
  demo: PlayIcon,
  privacy: ShieldIcon,
  other: FlagIcon,
} as const;

/** Every link to this page carries ?source=<page>, and ?topic=<kind>&product=<product> when the page knows them: both are
    pre-selected from it — Support and Verikora from Verikora's footer, the building blocks from open source — and nothing is
    pre-selected from a page about Krizaka as a whole. The static page renders without a choice until the URL is read. */
export default function ContactForm({
  defaultPreset = { kind: null, product: null },
}: Readonly<{
  defaultPreset?: ContactPreset;
}>) {
  return (
    <Suspense fallback={<Form preset={defaultPreset} source={null} />}>
      <FromUrl defaultPreset={defaultPreset} />
    </Suspense>
  );
}

function FromUrl({ defaultPreset }: Readonly<{ defaultPreset: ContactPreset }>) {
  const params = useSearchParams();
  const source = cleanSource(params.get("source"));
  const found = presetFromQuery({ topic: params.get("topic"), product: params.get("product"), source });
  const preset = { kind: found.kind ?? defaultPreset.kind, product: found.product ?? defaultPreset.product };
  return <Form key={`${preset.kind}-${preset.product}-${source}`} preset={preset} source={source} />;
}

/** Step two: the code mailed to the address. A wrong code stays here (with the tries left); a destroyed or expired one sends the visitor back. */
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

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (code.replace(/\s/g, "").length < 6) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/contact/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, email, code }),
      });
      if (res.ok) return onVerified();
      const body = (await res.json().catch(() => ({}))) as { error?: string; attemptsLeft?: number };
      setError(verifyErrorText(c.errors, body.error, body.attemptsLeft));
      if (body.error === "contact.code_invalid") setCode("");
    } catch {
      setError(c.errors.other);
    }
    setBusy(false);
    codeRef.current?.focus();
  }

  return (
    <form className="kz-cf" onSubmit={submit} noValidate>
      <h3>{c.verifyTitle}</h3>
      <p>{format(c.verifyBody, { email })}</p>
      <label className="kz-cf-field">
        <span>{c.codeLabel}</span>
        <input
          ref={codeRef}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={12}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          aria-invalid={error ? true : undefined}
        />
      </label>
      {error && (
        <p className="kz-cf-error" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" variant="primary" shape="cut" size="lg" disabled={busy}>
        {busy ? c.verifying : c.verifyButton}
      </Button>
      <button type="button" className="kz-cf-ghost" onClick={onBack}>
        {c.verifyBack}
      </button>
      <style>{STYLES}</style>
    </form>
  );
}

function Form({ preset, source }: Readonly<{ preset: ContactPreset; source: string | null }>) {
  const { t, locale } = useI18n();
  const c = t.site.contactForm;
  const [kind, setKind] = useState<ContactKind | null>(preset.kind);
  const [product, setProduct] = useState<ContactProduct | null>(preset.product);
  const [topicMissing, setTopicMissing] = useState(false);
  const [timeline, setTimeline] = useState<ContactTimeline | null>(null);
  const [segment, setSegment] = useState<ContactSegment | null>(null);
  const [segmentMissing, setSegmentMissing] = useState(false);
  const [resumeOn, setResumeOn] = useState<Date | null>(null);
  const [values, setValues] = useState({ name: "", email: "", company: "", message: "" });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  const [status, setStatus] = useState<Status>("idle");
  const [serverError, setServerError] = useState<{ text: string; field?: string } | null>(null);
  const [sentTo, setSentTo] = useState({ name: "", email: "" });
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaNonce, setCaptchaNonce] = useState(0);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status === "sent") doneRef.current?.focus();
  }, [status]);

  const invalid = (field: Field) =>
    (touched[field] && !isValidContactField(field, values[field])) || serverError?.field === field;
  const set = (field: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [field]: e.target.value }));
  const leave = (field: Field) => () => setTouched((x) => ({ ...x, [field]: true }));

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields: Field[] = ["name", "email", "message"];
    setTouched({ name: true, email: true, message: true });
    if (!kind) {
      setTopicMissing(true);
      formRef.current?.querySelector<HTMLElement>('input[name="topic"]')?.focus();
      return;
    }
    if (asksSegment(source) && !segment) {
      setSegmentMissing(true);
      formRef.current?.querySelector<HTMLElement>("#cf-segment button")?.focus();
      return;
    }
    const firstInvalid = fields.find((f) => !isValidContactField(f, values[f]));
    if (firstInvalid) {
      formRef.current?.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    if (CAPTCHA_SITE_KEY && !captcha) {
      setStatus("error");
      setServerError({ text: c.errors.captcha_failed });
      return;
    }
    const website = (new FormData(e.currentTarget).get("website") as string) ?? "";
    setStatus("sending");
    setServerError(null);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          kind,
          product,
          timeline,
          segment,
          website,
          locale,
          source,
          captchaToken: captcha,
        }),
      });
      if (res.ok) {
        // Verify first: the message waits on the server until the code mailed to the address comes back.
        const held = (await res.json().catch(() => ({}))) as { challengeId?: string };
        setSentTo({ name: values.name.trim().split(/\s+/)[0], email: values.email.trim() });
        setChallengeId(held.challengeId ?? null);
        setStatus(held.challengeId ? "verify" : "error");
        if (!held.challengeId) setServerError({ text: c.errors.other });
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
      setStatus("error");
      if (body.error === "contact.captcha_failed") {
        setCaptcha(null);
        setCaptchaNonce((n) => n + 1);
      }
      setServerError({ text: startErrorText(c.errors, body.error), field: body.field });
    } catch {
      setStatus("error");
      setServerError({ text: c.errors.other });
    }
  }

  const backToForm = () => {
    setChallengeId(null);
    setServerError(null);
    setStatus("idle");
  };

  const reset = () => {
    setChallengeId(null);
    setValues({ name: "", email: "", company: "", message: "" });
    setTouched({});
    setTimeline(null);
    setSegment(null);
    setStatus("idle");
  };

  if (status === "sent") {
    return (
      <div className="kz-cf kz-cf-done" role="status" tabIndex={-1} ref={doneRef}>
        <span className="kz-cf-done-mark" aria-hidden>
          <CheckIcon size={26} aria-hidden />
        </span>
        <h3>{c.sentTitle}</h3>
        <p>
          {resumeOn
            ? format(c.sentPausedBody, {
                name: sentTo.name,
                email: sentTo.email,
                date: format(c.resumeDate, {
                  day: String(resumeOn.getUTCDate()),
                  month: c.months[resumeOn.getUTCMonth()],
                }),
              })
            : format(c.sentBody, { name: sentTo.name, email: sentTo.email })}
        </p>
        <button type="button" className="kz-cf-ghost" onClick={reset}>
          <ForwardIcon size={14} aria-hidden /> {c.another}
        </button>
        <style>{STYLES}</style>
      </div>
    );
  }

  if (challengeId) {
    return (
      <CodeStep
        challengeId={challengeId}
        email={sentTo.email}
        onVerified={() => {
          setResumeOn(kind === "demo" ? demoResumeDate(new Date()) : null);
          setStatus("sent");
        }}
        onBack={backToForm}
      />
    );
  }

  const count = values.message.length;

  return (
    <form
      ref={formRef}
      className="kz-cf"
      onSubmit={onSubmit}
      noValidate
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) formRef.current?.requestSubmit();
      }}
    >
      <fieldset className="kz-cf-step">
        <legend>
          <span className="kz-cf-num">1</span> {c.stepTopic}
        </legend>
        <div
          className="kz-cf-topics"
          role="radiogroup"
          aria-required="true"
          aria-invalid={topicMissing || undefined}
          aria-describedby={topicMissing ? "kz-cf-topic-error" : undefined}
        >
          {CONTACT_KINDS.map((id) => {
            const Icon = KIND_ICON[id];
            return (
              <label key={id} className="kz-cf-topic" data-selected={kind === id || undefined}>
                <input
                  type="radio"
                  name="topic"
                  value={id}
                  checked={kind === id}
                  onChange={() => {
                    setKind(id);
                    setTopicMissing(false);
                  }}
                />
                <span className="kz-cf-topic-icon">
                  <Icon size={22} aria-hidden />
                </span>
                <span className="kz-cf-topic-text">
                  <strong>{c.topics[id]}</strong>
                  <small>{c.topicHints[id]}</small>
                </span>
                <span className="kz-cf-topic-check" aria-hidden>
                  <CheckIcon size={12} aria-hidden />
                </span>
              </label>
            );
          })}
        </div>
        {topicMissing && (
          <p id="kz-cf-topic-error" className="kz-cf-error" role="alert">
            {c.errors.topic}
          </p>
        )}
        <div className="kz-cf-field">
          <span id="cf-product">{c.stepProduct}</span>
          <fieldset className="kz-cf-chips" aria-labelledby="cf-product">
            {CONTACT_PRODUCTS.map((id) => (
              <button
                key={id}
                type="button"
                className="kz-cf-chip"
                aria-pressed={product === id}
                onClick={() => setProduct((current) => (current === id ? null : id))}
              >
                {c.products[id]}
              </button>
            ))}
          </fieldset>
        </div>
      </fieldset>

      <fieldset className="kz-cf-step">
        <legend>
          <span className="kz-cf-num">2</span> {c.stepDetails}
        </legend>
        <div className="kz-cf-row">
          <label className="kz-cf-field">
            <span>{c.name}</span>
            <input
              name="name"
              value={values.name}
              onChange={set("name")}
              onBlur={leave("name")}
              maxLength={120}
              autoComplete="name"
              aria-invalid={invalid("name") || undefined}
              aria-describedby={invalid("name") ? "cf-name-error" : undefined}
              aria-errormessage={invalid("name") ? "cf-name-error" : undefined}
            />
            {invalid("name") && (
              <em id="cf-name-error" role="alert">
                {c.fieldErrors.name}
              </em>
            )}
          </label>
          <label className="kz-cf-field">
            <span>{c.email}</span>
            <input
              name="email"
              type="email"
              inputMode="email"
              value={values.email}
              onChange={set("email")}
              onBlur={leave("email")}
              maxLength={200}
              autoComplete="email"
              aria-invalid={invalid("email") || undefined}
              aria-describedby={invalid("email") ? "cf-email-error" : undefined}
              aria-errormessage={invalid("email") ? "cf-email-error" : undefined}
            />
            {invalid("email") && (
              <em id="cf-email-error" role="alert">
                {c.fieldErrors.email}
              </em>
            )}
          </label>
        </div>
        <label className="kz-cf-field">
          <span>
            {c.company} <i>— {c.optional}</i>
          </span>
          <input
            name="company"
            value={values.company}
            onChange={set("company")}
            maxLength={160}
            autoComplete="organization"
          />
        </label>
      </fieldset>

      <fieldset className="kz-cf-step">
        <legend>
          <span className="kz-cf-num">3</span> {c.stepMessage}
        </legend>
        {asksSegment(source) && (
          <div className="kz-cf-field" id="cf-segment">
            <span id="cf-segment-label">{c.stepSegment}</span>
            <fieldset className="kz-cf-chips" aria-labelledby="cf-segment-label">
              {CONTACT_SEGMENTS.map((id) => (
                <Button
                  key={id}
                  type="button"
                  variant="outline"
                  size="sm"
                  shape="pill"
                  aria-pressed={segment === id}
                  onClick={() => {
                    setSegment(id);
                    setSegmentMissing(false);
                  }}
                >
                  {c.segments[id]}
                </Button>
              ))}
            </fieldset>
            {segmentMissing && <em role="alert">{c.fieldErrors.segment}</em>}
          </div>
        )}
        <div className="kz-cf-field">
          <span id="cf-timeline">
            {c.timeline} <i>— {c.optional}</i>
          </span>
          <fieldset className="kz-cf-chips" aria-labelledby="cf-timeline">
            {CONTACT_TIMELINES.map((id) => (
              <button
                key={id}
                type="button"
                className="kz-cf-chip"
                aria-pressed={timeline === id}
                onClick={() => setTimeline((current) => (current === id ? null : id))}
              >
                {c.timelines[id]}
              </button>
            ))}
          </fieldset>
        </div>
        <label className="kz-cf-field">
          <span>{c.message}</span>
          <textarea
            name="message"
            value={values.message}
            onChange={set("message")}
            onBlur={leave("message")}
            maxLength={MESSAGE_MAX}
            rows={6}
            placeholder={c.placeholders[kind ?? "other"]}
            aria-invalid={invalid("message") || undefined}
            aria-describedby={invalid("message") ? "cf-message-error" : "cf-message-count"}
            aria-errormessage={invalid("message") ? "cf-message-error" : undefined}
          />
          <span className="kz-cf-under">
            {invalid("message") ? (
              <em id="cf-message-error" role="alert">
                {c.fieldErrors.message}
              </em>
            ) : (
              <span className="kz-cf-hint">{c.shortcut}</span>
            )}
            <span id="cf-message-count" className="kz-cf-count" data-near={count > MESSAGE_MAX * 0.9 || undefined}>
              {format(c.counter, { count: count.toLocaleString(locale), max: MESSAGE_MAX.toLocaleString(locale) })}
            </span>
          </span>
        </label>
      </fieldset>

      {/* Honeypot: hidden from people and assistive tech, filled by bots. */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="kz-cf-hp" />

      <CaptchaWidget key={captchaNonce} label={c.captchaLabel} language={locale} onToken={setCaptcha} />

      {serverError && (
        <p className="kz-cf-error" role="alert">
          <WarningIcon size={15} aria-hidden /> {serverError.text}
        </p>
      )}

      <div className="kz-cf-foot">
        <Button
          type="submit"
          variant="primary"
          size="lg"

          className="kz-cf-submit"
          loading={status === "sending"}
          status={serverError ? "error" : null}
        >
          {status === "sending" ? c.sending : c.send}
          {status !== "sending" && <ForwardIcon size={16} aria-hidden />}
        </Button>
        <span>{c.privacy}</span>
      </div>
      <style>{STYLES}</style>
    </form>
  );
}

const STYLES = `
  .kz-cf { display:grid; gap:28px; padding:clamp(20px, 3vw, 32px); border-radius:22px; text-align:left;
    background:var(--kz-surface-1); border:1px solid var(--kz-border-subtle); }
  .kz-cf-step { display:grid; gap:14px; margin:0; padding:0; border:0; min-width:0; }
  .kz-cf-step legend { display:flex; align-items:center; gap:10px; padding:0; margin-bottom:14px;
    font-family:var(--font-display), system-ui, sans-serif; font-size:15px; font-weight:700; color:var(--kz-text-primary); }
  .kz-cf-num { display:inline-grid; place-items:center; width:22px; height:22px; border-radius:50%; font-size:11.5px; font-weight:700;
    color:var(--kz-accent); border:1px solid color-mix(in srgb, var(--kz-accent) 45%, transparent); }

  .kz-cf-topics { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap:10px; }
  .kz-cf-topic { position:relative; display:flex; align-items:flex-start; gap:12px; padding:14px; border-radius:14px; cursor:pointer;
    background:var(--kz-surface-0); border:1px solid var(--kz-border-default);
    transition:border-color 160ms ease, background-color 160ms ease, transform 160ms ease; }
  .kz-cf-topic:hover { border-color:var(--kz-border-strong); }
  .kz-cf-topic input { position:absolute; opacity:0; pointer-events:none; }
  .kz-cf-topic:has(input:focus-visible) { outline:2px solid var(--kz-accent); outline-offset:2px; }
  .kz-cf-topic[data-selected] { border-color:var(--kz-accent); background:color-mix(in srgb, var(--kz-accent) 7%, var(--kz-surface-0)); }
  .kz-cf-topic-icon { display:grid; place-items:center; width:36px; height:36px; flex-shrink:0; border-radius:10px;
    color:var(--kz-text-secondary); background:var(--kz-surface-2); }
  .kz-cf-topic[data-selected] .kz-cf-topic-icon { color:var(--kz-accent); }
  .kz-cf-topic-text { display:grid; gap:3px; min-width:0; padding-right:18px; }
  .kz-cf-topic-text strong { font-size:14px; color:var(--kz-text-primary); }
  .kz-cf-topic-text small { font-size:12.5px; line-height:1.45; color:var(--kz-text-secondary); }
  .kz-cf-topic-check { position:absolute; top:10px; right:10px; display:grid; place-items:center; width:18px; height:18px; border-radius:50%;
    color:var(--kz-on-accent); background:var(--kz-accent); opacity:0; transform:scale(.6); transition:opacity 160ms ease, transform 160ms ease; }
  .kz-cf-topic[data-selected] .kz-cf-topic-check { opacity:1; transform:scale(1); }

  .kz-cf-row { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap:14px; }
  .kz-cf-field { display:grid; gap:7px; font-size:12.5px; font-weight:600; color:var(--kz-text-secondary); }
  .kz-cf-field i { font-style:normal; font-weight:400; color:var(--kz-text-secondary); }
  .kz-cf input:not([type=radio]), .kz-cf textarea {
    width:100%; padding:12px 14px; border-radius:12px; font:inherit; font-size:15px; font-weight:400;
    color:var(--kz-text-primary); background:var(--kz-surface-0); border:1px solid var(--kz-border-default);
    transition:border-color 160ms ease, box-shadow 160ms ease; }
  .kz-cf textarea { resize:vertical; min-height:150px; line-height:1.6; }
  .kz-cf textarea::placeholder { color:var(--kz-text-muted); }
  .kz-cf :is(input,textarea):focus-visible { outline:none; border-color:var(--kz-accent);
    box-shadow:0 0 0 3px color-mix(in srgb, var(--kz-accent) 22%, transparent); }
  .kz-cf [aria-invalid="true"] { border-color:var(--kz-danger); }
  .kz-cf-field em, .kz-cf-under em { font-style:normal; font-weight:500; font-size:12.5px; color:var(--kz-danger); }
  .kz-cf-under { display:flex; justify-content:space-between; gap:12px; font-weight:400; }
  .kz-cf-hint { font-size:12px; color:var(--kz-text-secondary); }
  .kz-cf-count { margin-left:auto; font-family:var(--font-mono, monospace); font-size:11.5px; color:var(--kz-text-secondary); }
  .kz-cf-count[data-near] { color:var(--kz-danger); }

  .kz-cf-chips { display:flex; flex-wrap:wrap; gap:8px; border:0; margin:0; padding:0; min-width:0; }
  .kz-cf-chip { padding:8px 14px; border-radius:999px; font:inherit; font-size:13px; font-weight:500; cursor:pointer;
    color:var(--kz-text-secondary); background:var(--kz-surface-0); border:1px solid var(--kz-border-default);
    transition:border-color 160ms ease, color 160ms ease, background-color 160ms ease; }
  .kz-cf-chip:hover { color:var(--kz-text-primary); }
  .kz-cf-chip[aria-pressed="true"] { color:var(--kz-accent); border-color:var(--kz-accent);
    background:color-mix(in srgb, var(--kz-accent) 8%, var(--kz-surface-0)); }
  .kz-cf-chip:focus-visible { outline:2px solid var(--kz-accent); outline-offset:2px; }

  .kz-cf-captcha { min-height:65px; margin:0; padding:0; border:0; min-inline-size:0; }
  .kz-cf-hp { position:absolute; left:-10000px; width:1px; height:1px; opacity:0; }
  .kz-cf-error { display:flex; gap:8px; align-items:center; margin:0; font-size:13px; color:var(--kz-danger); }
  .kz-cf-foot { display:flex; flex-wrap:wrap; align-items:center; gap:14px 18px; padding-top:4px; }
  .kz-cf-foot > span { font-size:12px; color:var(--kz-text-secondary); }
  @media (max-width:560px) { .kz-cf-submit { width:100%; } }

  .kz-cf-done { justify-items:center; text-align:center; gap:12px; padding:clamp(32px, 6vw, 56px) 24px; outline:none; }
  .kz-cf-done h3 { margin:6px 0 0; font-family:var(--font-display), system-ui, sans-serif; font-size:22px; color:var(--kz-text-primary); }
  .kz-cf-done p { margin:0; max-width:420px; font-size:15px; line-height:1.6; color:var(--kz-text-secondary); }
  .kz-cf-done-mark { display:grid; place-items:center; width:56px; height:56px; border-radius:50%;
    color:var(--kz-success); background:color-mix(in srgb, var(--kz-success) 14%, transparent);
    animation:kz-cf-pop 420ms cubic-bezier(.16,1,.3,1) both; }
  @keyframes kz-cf-pop { from { transform:scale(.5); opacity:0; } to { transform:scale(1); opacity:1; } }
  .kz-cf-ghost { display:inline-flex; align-items:center; gap:8px; margin-top:8px; padding:10px 16px; border-radius:10px; cursor:pointer;
    font:inherit; font-size:13px; font-weight:600; color:var(--kz-text-secondary); background:transparent; border:1px solid var(--kz-border-default); }
  .kz-cf-ghost:hover { color:var(--kz-text-primary); border-color:var(--kz-border-strong); }

  @media (prefers-reduced-motion: reduce) {
    .kz-cf *, .kz-cf-done-mark { animation:none !important; transition:none !important; }
  }
`;
