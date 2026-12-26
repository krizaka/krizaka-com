/* The Krizaka family as this site shows it, read from @krizaka/org: names, addresses, one line each. Nothing about a member is
   typed here. Components only draw these lists. */
import { family } from "@krizaka/org";
import type { MarkId } from "@krizaka/ui";
import { familyLabels } from "@krizaka/ui/sites";

import type { Locale } from "./locales.ts";
import { typo } from "./typography.ts";

export type Member = (typeof family)[number];

/** The kinds this site picks out, of the org's closed set. */
const Kind = { Blog: "blog", Library: "library", Method: "method", Product: "product" } as const satisfies Record<
  string,
  Member["kind"]
>;

/** The members that have a mark of their own. */
const MARKS: readonly MarkId[] = ["krizaka", "sovkora", "verikora", "folioviv", "kridoc", "agents"];
const hasMark = (member: Member): member is Member & { id: MarkId } => (MARKS as readonly string[]).includes(member.id);

/** The company, then its products, in the org's order. */
export const MARKED = family.filter(hasMark);
export const PRODUCTS = MARKED.filter((member) => member.group === "products");
/** Of these, the ones a customer will use: what a search engine or an assistant is told is a product. */
export const APPLICATIONS = PRODUCTS.filter((member) => member.kind === Kind.Product);
/** Krizaka Agents, how the products are built: it is listed beside them, and never said to be one of them. */
export const METHOD = family.find((member) => member.kind === Kind.Method);
/** The four public libraries. Krizaka Lab is open source too, but it holds experiments, not a library: it is not listed. */
export const LIBRARIES = family.filter((member) => member.kind === Kind.Library);
/** Where the company's long story is told, chapter by chapter. Its address in a language is `BLOG_HOME` (lib/site.ts). */
export const BLOG = family.find((member) => member.kind === Kind.Blog);
/** The sites that wear the Krizaka mark: the blog, then the libraries. */
export const UNDER_THE_KRIZAKA_MARK = [...(BLOG ? [BLOG] : []), ...LIBRARIES];

/** A member's name; the blog's is a common noun, « Blogue » in French: the library's label, the org does not translate it yet. */
export const nameOf = (member: Member, locale: Locale): string =>
  (member.kind === Kind.Blog && familyLabels[locale].company?.blog) || member.name;

/** The status words of the site: a released product says none. */
type StatusWords = { nav: { status: Partial<Record<Member["status"], string>> } };
/** Where a member stands, in words; nothing for a released one, nor for the method, which is no product to come. */
export const stateOf = (member: Member, { nav }: StatusWords): string =>
  member.kind === Kind.Method ? "" : (nav.status[member.status] ?? "");

/** The org's one line of a member, to read beside its name: the org starts some with « Sovkora : », already said by the name. */
export function sentenceOf(member: Member, locale: Locale): string {
  const line = member.words.line[locale];
  const rest = line.startsWith(member.name) ? line.slice(member.name.length).replace(/^\s*:\s*/, "") : line;
  return typo(rest.charAt(0).toUpperCase() + rest.slice(1), locale);
}
