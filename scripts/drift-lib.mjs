/* The weekly drift check, pure (scripts/check-drift.mjs does the network; tests/drift.test.mjs proves these rules).
   A claim of the site is compared with its true source; a finding is either `drift` (the source moved: the claim is to
   correct) or `missing` (the source cannot be read: the check fails loudly, nothing is guessed). */

import { validateChecklist } from "./dev-preview-lib.mjs";

/** The statuses of @krizaka/org against the dev-preview.json of each product (`checklists[id]` undefined = unreadable). */
export function statusFindings(statuses, checklists, { today }) {
  const out = [];
  for (const [id, status] of Object.entries(statuses)) {
    const c = checklists[id];
    if (!c) {
      out.push({ kind: "missing", claim: `${id}.status`, message: `dev-preview.json of ${id} cannot be read` });
      continue;
    }
    const { complete } = validateChecklist(c, { today });
    if (complete && status !== "devPreview") {
      out.push({
        kind: "drift",
        claim: `${id}.status`,
        message: `its checklist is complete: @krizaka/org says "${status}", the source supports "devPreview"`,
      });
    }
    if (!complete && status === "devPreview") {
      out.push({
        kind: "drift",
        claim: `${id}.status`,
        message: `@krizaka/org says "devPreview", its checklist is incomplete`,
      });
    }
  }
  return out;
}

/** `answers`: `{ url: httpStatus | null }` (null = unreachable). Every URL a page links to or loads must answer < 400. */
export function urlFindings(claim, answers) {
  return Object.entries(answers)
    .filter(([, s]) => s === null || s >= 400)
    .map(([url, s]) => ({
      kind: "missing",
      claim,
      message: s === null ? `${url} is unreachable` : `${url} answers ${s}`,
    }));
}

/** Every demo-shop address (`https://<shop>.folioviv.shop/…`) a text links, once, in order. The weekly check fetches each one:
    a shop that does not answer (krizaka-internal#1907) must not stay linked from a public page. */
export function shopUrls(text) {
  const found = text.match(/https:\/\/[a-z0-9-]+\.folioviv\.shop[^\s"'<>)\]`\\]*/g) ?? [];
  return [...new Set(found)];
}

/** The report and the exit code: any `missing` fails; a `drift` is said in the log, and only fails with `strict`. */
export function verdict(findings, { strict = false } = {}) {
  const missing = findings.filter((f) => f.kind === "missing");
  const drift = findings.filter((f) => f.kind === "drift");
  const lines = [...missing, ...drift].map((f) => `${f.kind.toUpperCase()} ${f.claim}: ${f.message}`);
  return {
    ok: missing.length === 0 && (!strict || drift.length === 0),
    lines,
    drift: drift.length,
    missing: missing.length,
  };
}

/** The repositories the site may claim: the organisation's public ones. A product's repository is private and never listed. */
export function publicRepositories(members) {
  return members.flatMap((m) =>
    m.kind !== "product" && m.visibility === "public" && m.urls.repo ? [m.urls.repo] : [],
  );
}
