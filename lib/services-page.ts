/* « Krizaka Entreprise » (/services), as data: its sections in order, the two services, the questions people ask and the public
   work it stands on. The page (app/[locale]/services/page.tsx) maps them and only draws; the words are messages (site.services),
   the libraries and the blog are the org's (lib/family.ts). No price of any kind (founder, 2026-11-03). */
import { BLOG, LIBRARIES } from "./family.ts";

export const SERVICES_SECTIONS = ["hero", "offers", "proof", "questions", "closing"] as const;
export type ServicesSection = (typeof SERVICES_SECTIONS)[number];

export const OFFERS = ["modules", "maintenance"] as const;
export const QUESTIONS = ["scope", "code", "stack", "start"] as const;

/** The libraries a company's module is built with. */
const BUILT_WITH: ReadonlySet<string> = new Set(["ui", "java", "ts"]);
/** What the offer stands on: those libraries, then the blog. No product, and no repository. */
export const PROOF = [...LIBRARIES.filter((member) => BUILT_WITH.has(member.id)), ...(BLOG ? [BLOG] : [])];
