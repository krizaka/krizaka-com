import { getDictionary } from "./i18n.ts";
/* ═══════════════════════════════════════════════════════════════════
   Structured data (schema.org / JSON-LD) builders.

   Entities are emitted as a single linked @graph and cross-referenced by
   stable @id, so Google's Knowledge Graph reads Krizaka (Organization) and
   krizaka.com (WebSite) as one connected knowledge unit. The words are the
   pages': the home's lead, and the sentence of each member of the family.
   ═══════════════════════════════════════════════════════════════════ */

import { org } from "@krizaka/org";
import { familyNodes } from "./family-nodes.ts";
import { SITE_URL, GITHUB_ORG_URL, NPM_ORG_URL } from "./site.ts";

export type Locale = "fr" | "en";

const ORG_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const HREFLANG: Record<Locale, string> = { fr: "fr-CA", en: "en" };
const hreflangOf = (locale: Locale) => HREFLANG[locale];

/** Sitewide @graph: Organization · WebSite · what the organization owns. */
export function buildSiteGraph(locale: Locale) {
  const owned = familyNodes(locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": ORG_ID,
        name: "Krizaka",
        url: SITE_URL,
        description: getDictionary(locale).site.home.hero.lead,
        knowsAbout: [
          "Design systems",
          "React and React Native components",
          "Spring Boot building blocks",
          "Privacy law in Québec (Law 25)",
        ],
        logo: `${SITE_URL}/favicon.svg`,
        sameAs: [GITHUB_ORG_URL, NPM_ORG_URL, ...org.links.social.map((s) => s.url)],
        address: {
          "@type": "PostalAddress",
          addressLocality: "Montréal",
          addressRegion: "QC",
          addressCountry: "CA",
        },
        areaServed: [
          { "@type": "Country", name: "Canada" },
          { "@type": "AdministrativeArea", name: "Québec" },
        ],
        owns: owned.map((n) => ({ "@id": n["@id"] })),
      },
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE_URL,
        name: "Krizaka",
        inLanguage: hreflangOf(locale),
        publisher: { "@id": ORG_ID },
      },
      ...owned,
    ],
  };
}

/** /services: the one offer, a schema.org Service provided by the Organization (no price node). */
export function buildServiceJsonLd(
  locale: Locale,
  s: { name: string; description: string; covers: readonly string[] },
) {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${SITE_URL}/#entreprise`,
    name: s.name,
    description: s.description,
    serviceType: s.covers,
    inLanguage: hreflangOf(locale),
    url: `${SITE_URL}/${locale}/services`,
    provider: { "@id": ORG_ID },
    areaServed: [{ "@type": "Country", name: "Canada" }],
  };
}

/** /about: the page that says who the Organization is. */
export function buildAboutJsonLd(locale: Locale, page: { name: string; description: string }) {
  return {
    "@context": "https://schema.org",
    "@type": "AboutPage",
    ...page,
    url: `${SITE_URL}/${locale}/about`,
    inLanguage: hreflangOf(locale),
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: { "@id": ORG_ID },
  };
}
