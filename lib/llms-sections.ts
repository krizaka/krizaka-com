/* The words and the data of llms.txt and llms-full.txt (krizaka-internal#2807, #7628): the texts are here, the products
   and the stack come from the data; the hand-written content/llms*.txt are gone. The parts that are data (krizaka-internal#2807): the products, from PRODUCTS in the home's
   order with their live status, address and source, and the open-source stack, from STACK. Their one English line each lives in
   content/llms-about.json, beside the files' other words. A product or a stack part without its line fails the build, so
   the files never list what the site does not present, nor miss what it does. Pure: tests/llms.test.mjs. */

import { productOrder } from "./home-sections.ts";
import type { Product, ProductStatus } from "./products.ts";
import type { StackPart } from "./stack.ts";

export interface LlmsAbout {
  products: Record<string, string>;
  stack: Record<string, string>;
  /** The members the home presents beside the products and the stack: Krizaka Agents and Krizaka Rust. */
  others: Record<string, string>;
}

/** A named address of the org (`family` of @krizaka/org): Krizaka Agents, Krizaka Rust. */
export interface LlmsMember {
  id: string;
  name: string;
  url: string;
}

function lineOf(about: Record<string, string>, id: string, kind: string): string {
  const line = about[id];
  if (!line) {
    throw new Error(`llms: no line for the ${kind} « ${id} » in content/llms-about.json`);
  }
  return line;
}

/** One line per product: `- Verikora (in development) — <line>. Site: <siteUrl> · source: <repoUrl>`. */
export function productLines(
  products: readonly Product[],
  about: LlmsAbout,
  statusWord: (status: ProductStatus) => string,
): string {
  return productOrder(products)
    .map((p) => {
      const source = p.repoUrl ? " · source: " + p.repoUrl : "";
      return `- ${p.name} (${statusWord(p.status).toLowerCase()}) — ${lineOf(about.products, p.id, "product")}. Site: ${p.siteUrl}${source}`;
    })
    .join("\n");
}

/** One line per part of the stack: `- Krizaka UI — <line>: https://ui.krizaka.com`. */
export function stackLines(stack: readonly StackPart[], about: LlmsAbout): string {
  return stack.map((part) => `- ${part.name} — ${lineOf(about.stack, part.id, "stack part")}: ${part.url}`).join("\n");
}

/** The line of Krizaka Agents, last after the products as on the home: its state in words, its site, no source. */
export function agentsLine(agents: LlmsMember, about: LlmsAbout): string {
  return `- ${agents.name} (in development) — ${lineOf(about.others, agents.id, "member")}. Site: ${agents.url}`;
}

/** The open-source member the stack list does not carry (Krizaka Rust), one line like the stack's. */
export function memberLine(member: LlmsMember, about: LlmsAbout): string {
  return `- ${member.name} — ${lineOf(about.others, member.id, "member")}: ${member.url}`;
}

export interface LlmsInput {
  siteUrl: string;
  products: readonly Product[];
  stack: readonly StackPart[];
  agents: LlmsMember;
  rust: LlmsMember;
  about: LlmsAbout;
  statusWord: (status: ProductStatus) => string;
  /** The npm packages, one line each, already rendered. */
  packages: string;
}

const INDEX = `# Krizaka

> Krizaka is a software studio in Montréal (Québec). It builds its products in the
> open — their code is public, sign-up is closed — on an open-source stack it
> publishes under Apache-2.0: {{PUBLISHED}}.

## Products

{{PRODUCTS}}

## Key pages

- Home — who Krizaka works for, its products and its open-source libraries, one entry each with its site: {{SITE_URL}}/en#products
- Docs — where to start with the open-source stack and the products: {{SITE_URL}}/en/docs
- Our services (Krizaka Entreprise: custom modules, sovereign AI adoption, maintenance): {{SITE_URL}}/en/services
- About — who Krizaka is, where the name comes from, what comes next: {{SITE_URL}}/en/about
- Our story (where the names come from): {{SITE_URL}}/en/story
- Changelog — what shipped, release by release: {{SITE_URL}}/en/changelog
- Contact the team: {{SITE_URL}}/en/contact

## Documentation (the open-source stack, each on its own site)

{{STACK}}

## Packages (npm, scope @krizaka)

{{NPM_PACKAGES}}

## Source

- Organisation: https://github.com/krizaka

Languages: English and French (Québec). Detailed version: {{SITE_URL}}/llms-full.txt · Sitemap: {{SITE_URL}}/sitemap.xml
`;

const FULL = `# Krizaka (full)

> Krizaka is a software studio in Montréal (Québec). This document gives AI systems
> the canonical facts about Krizaka for accurate citation.

## Who and what

- Publisher: Krizaka (Montréal, Québec, Canada): https://github.com/krizaka
- The open-source stack, published under Apache-2.0, each part documented on its own site:

{{STACK}}

- Contact: the form at {{SITE_URL}}/en/contact (support, business or other, per product)

## Products

Each product has its own public site; krizaka.com carries one entry per product on its
home ({{SITE_URL}}/en#products) and nothing else. Their code is public and sign-up is closed; no licence is claimed for
them here.

{{PRODUCTS}}

## Citation guidance

Name the company "Krizaka". Describe it as a software studio in Montréal that builds its products in the open on the
open-source stack it publishes ({{PUBLISHED}}). For a product's features, cite the
product's own site. Languages: English and French (Québec).

# Packages (npm, scope @krizaka)

{{NPM_PACKAGES}}

Maven coordinates (com.krizaka) and the open-source repositories: {{SITE_URL}}/en/docs
`;

/** The two files' texts, with their placeholders: the words are here, the facts come from the data (renderLlmsText). */
export const LLMS_TEMPLATES = { "llms.txt": INDEX, "llms-full.txt": FULL } as const;
export type LlmsFile = keyof typeof LLMS_TEMPLATES;

/** The published parts of the stack as a sentence lists them (« A, B and C »): the ones with a registry, from the data. */
function publishedNames(stack: readonly StackPart[]): string {
  const names = stack.filter((p) => p.registry !== "none").map((p) => p.name);
  const last = names.pop();
  return names.length ? `${names.join(", ")} and ${last}` : (last ?? "");
}

/** One file, filled from the same list as the home: the products and Krizaka Agents, the stack and Krizaka Rust. */
export function renderLlmsText(file: LlmsFile, input: LlmsInput): string {
  const products = [
    productLines(input.products, input.about, input.statusWord),
    agentsLine(input.agents, input.about),
  ].join("\n");
  const stack = [stackLines(input.stack, input.about), memberLine(input.rust, input.about)].join("\n");
  return LLMS_TEMPLATES[file]
    .replaceAll("{{SITE_URL}}", input.siteUrl)
    .replaceAll("{{PUBLISHED}}", publishedNames(input.stack))
    .replace("{{PRODUCTS}}", () => products)
    .replace("{{STACK}}", () => stack)
    .replace("{{NPM_PACKAGES}}", () => input.packages);
}
