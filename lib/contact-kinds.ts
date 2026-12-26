/* The kinds and the products of the contact form, and the old names kept so every link already written keeps working
   (`/contact?topic=<old-name>`, a message posted by a page loaded before the kinds existed). Data and two lookups, nothing else:
   a product is known by its commercial id (verikora, folioviv, sovkora, kridoc, blocks); the retired code names (from @krizaka/org) and the old topics are aliases. */

import { CODE_NAMES } from "@krizaka/org";

/* What a message is, so that each received one says it: business (enterprise, partnership), a privacy request to the privacy officer
   (Law 25), anything else. The first one is chosen when a link says none (krizaka-internal#8106). */
export const CONTACT_KINDS = ["business", "privacy", "other"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

/* What it is about, by COMMERCIAL id (the building blocks are the stack's libraries). */
/** In the site's order (`productOrder`, lib/home-sections.ts), then the building blocks (tests/contact-order.test.mjs). */
export const CONTACT_PRODUCTS = ["sovkora", "verikora", "folioviv", "kridoc", "blocks"] as const;
export type ContactProduct = (typeof CONTACT_PRODUCTS)[number];

/** The kind and the product a link or a page implies; each is null when it implies none. */
export interface ContactPreset {
  kind: ContactKind | null;
  product: ContactProduct | null;
}

/** A product's commercial id from any of its names: the id itself, or a retired code name that old links and repositories
    still carry (`CODE_NAMES` of @krizaka/org: accepted, never produced). */
const commercialId = (value: string): string => CODE_NAMES[value.toLowerCase()] ?? value;

/** The kinds the form had before: our products, our sent mail and the campaign carry them, and an old page still posts them. */
const LEGACY_KIND: ReadonlyMap<unknown, ContactKind> = new Map([
  ["enterprise", "business"],
  ["partnership", "business"],
  ["support", "other"],
  ["demo", "other"],
]);

/** A kind by its name, or by the name it had; null when it is neither. */
export const kindOf = (value: unknown): ContactKind | null =>
  CONTACT_KINDS.find((kind) => kind === value) ?? LEGACY_KIND.get(value) ?? null;

/** A product by any of its names, or null. */
export function productOf(value: unknown): ContactProduct | null {
  if (typeof value !== "string") {
    return null;
  }
  const id = commercialId(value);
  return CONTACT_PRODUCTS.find((p) => p === id) ?? null;
}

/** Whether a page loaded before Krizaka Agents left the choices posts it: the message is accepted, about no product. */
export const isFormerChoice = (value: unknown): boolean => value === "agents";

/** A `topic` as a preset: a kind, or a product (the topics before the kinds named one). */
export const presetOfTopic = (topic: unknown): ContactPreset => ({ kind: kindOf(topic), product: productOf(topic) });
