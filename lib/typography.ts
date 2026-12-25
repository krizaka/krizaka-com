/* The page's typography, applied to every message when the catalogue is read (lib/i18n.ts): the message files keep the plain
   characters a keyboard types, the visitor reads the typographic ones. */
import type { Locale } from "./locales.ts";

const NBSP = "\u00A0";

/** The curly apostrophe in both languages; in French, the no-break space before : ; ? ! and inside « ». Only a space already
 *  there becomes no-break, so an address or an hour keeps its colon as it is. */
export function typo(text: string, locale: Locale): string {
  const curly = text.replace(/(?<=[\p{L}}])'/gu, "’");
  if (locale !== "fr") {
    return curly;
  }
  return curly.replace(/ (?=[:;?!»])/g, NBSP).replace(/(?<=«) /g, NBSP);
}

/** The same value with every line of it set by `typo`. */
export function typeset<T>(node: T, locale: Locale): T {
  if (typeof node === "string") {
    return typo(node, locale) as T;
  }
  if (Array.isArray(node)) {
    return node.map((item: unknown) => typeset(item, locale)) as T;
  }
  if (node && typeof node === "object") {
    return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, typeset(value, locale)])) as T;
  }
  return node;
}
