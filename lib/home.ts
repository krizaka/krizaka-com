/* The home, as data: its sections in order and what each one lists. The page (app/[locale]/page.tsx) maps them and only draws;
   the products and the libraries are the org's (lib/family.ts), the words are messages (site.home). */
import type { SERVICES_PAGE_ORDER } from "./services-page.ts";

export const HOME_SECTIONS = ["hero", "products", "libraries", "services", "ways", "closing"] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/** The parts of Krizaka Entreprise the home names. */
export const HOME_OFFERS = ["modules", "maintenance"] as const satisfies ReadonlyArray<
  (typeof SERVICES_PAGE_ORDER.offers)[number]
>;

/** An address as people say it: `https://www.example.com` → `example.com`. */
export const spokenHostOf = (url: string): string => new URL(url).host.replace(/^www\./, "");
