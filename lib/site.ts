/* ═══════════════════════════════════════════════════════════════════
   KRIZAKA — Single source of truth for external identity & links.
   Used by the metadata, the structured data, the legal pages and the blog's links.
   ═══════════════════════════════════════════════════════════════════ */

import type { Locale } from "./locales.ts";

export const GITHUB_ORG = "krizaka";

/** The canonical host: www (the apex answers 308 to www, see deploy/digitalocean/app.yaml). */
export const SITE_URL = "https://www.krizaka.com";

/**
 * The company behind the site, as the Registraire des entreprises du Québec publishes it (certificate of 2026-10-08) — what a
 * footer and the legal pages must show. Never the head office's street (a home address), a phone or a tax account number:
 * those stay in the company's records (tests/legal-identity.test.mjs).
 */
export const COMPANY = {
  legalName: "Technologies Krizaka Inc.",
  name: "Technologies Krizaka",
  neq: "1182652231",
} as const;

export const GITHUB_ORG_URL = `https://github.com/${GITHUB_ORG}`;
export const NPM_ORG_URL = `https://www.npmjs.com/org/${GITHUB_ORG}`;

/** The company blog (its own site: krizaka/krizaka-blog). */
export const BLOG_URL = "https://blog.krizaka.com";
/** Its home in each language: English at the root, French under /fr. There is no /en: it answers 404. */
export const BLOG_HOME = { en: `${BLOG_URL}/`, fr: `${BLOG_URL}/fr/` } as const satisfies Record<Locale, string>;
