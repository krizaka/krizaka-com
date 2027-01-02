/* « À propos », as data: its sections in order and the company's facts. The page (app/[locale]/about/page.tsx) maps them and
   only draws; the words are messages (site.about), the facts are @krizaka/org's: none is typed here or in a message. */
import { org } from "@krizaka/org";

export const ABOUT_SECTIONS = ["hero", "company", "question", "name", "work", "next", "closing"] as const;
export type AboutSection = (typeof ABOUT_SECTIONS)[number];

/** Who publishes this site. */
export const COMPANY_FACTS = {
  legalName: org.company.legalName,
  neq: org.company.neq,
  place: `${org.company.city} (${org.company.region})`,
} as const;

/** Who founded the company: said on « À propos » and nowhere else (founder, 2027-01-01, the one exception to his rule of 2026-11-05).
    Apart from `COMPANY_FACTS`, which other files repeat (`lib/llms.ts`). */
export const FOUNDER = "Oussama Abid";

/** Where every product stands while the page says the home's two sentences (site.home.state): a test compares it with the org. */
export const PRODUCTS_STATE: (typeof org.products)[number]["status"] = "development";
