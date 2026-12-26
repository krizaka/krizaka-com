/* The family as schema.org nodes: the applications and the libraries the home lists, with the sentences it shows (lib/family.ts). A
   product is an application on its own site; a library is source code, public. */

import { APPLICATIONS, LIBRARIES, sentenceOf, type Member } from "./family.ts";
import type { Locale } from "./locales.ts";
import { SITE_URL } from "./site.ts";

const ORG_ID = `${SITE_URL}/#organization`;

/** The programming language of a library, a fact the org data does not carry; a member absent here names none. */
const LANGUAGE_OF: Readonly<Record<string, string>> = {
  ui: "TypeScript",
  java: "Java",
  ts: "TypeScript",
  rust: "Rust",
};

const siteOf = (member: Member) => member.urls.site ?? SITE_URL;
const saidOf = (member: Member, locale: Locale) => ({
  name: member.name,
  url: siteOf(member),
  description: sentenceOf(member, locale),
  publisher: { "@id": ORG_ID },
});

const appNode = (member: Member, locale: Locale) => ({
  "@type": "SoftwareApplication",
  "@id": `${siteOf(member)}/#software`,
  ...saidOf(member, locale),
});

const codeNode = (member: Member, locale: Locale) => ({
  "@type": "SoftwareSourceCode",
  "@id": `${siteOf(member)}/#source`,
  ...saidOf(member, locale),
  programmingLanguage: LANGUAGE_OF[member.id],
  license: "https://www.apache.org/licenses/LICENSE-2.0",
  codeRepository: member.urls.repo ?? undefined,
});

export const familyNodes = (locale: Locale) => [
  ...APPLICATIONS.map((member) => appNode(member, locale)),
  ...LIBRARIES.map((member) => codeNode(member, locale)),
];
