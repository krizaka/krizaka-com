/* The family as schema.org nodes, from `org.members` of @krizaka/org: the org's public products and open-source members,
   never an id typed here. Words are messages (`site.structuredData.family.<id>`). Pure, so tests import it. */

import { org } from "@krizaka/org";
import { isProduct } from "./product-status.ts";
import { SITE_URL } from "./site.ts";

const ORG_ID = `${SITE_URL}/#organization`;

type Member = (typeof org.members)[number];

/** The programming language of a library, a fact the org data does not carry; a member absent here names none. */
const LANGUAGE_OF: Readonly<Record<string, string>> = {
  ui: "TypeScript",
  java: "Java",
  ts: "TypeScript",
  rust: "Rust",
};
/** Its source is public under the Functional Source License, not Apache: the node names that licence. */
const FSL_IDS: readonly string[] = ["kridoc"];

const isFamily = (m: Member) => (isProduct(m) || m.group === "open-source") && m.visibility === "public";
export const familyMembers = (): Member[] => org.members.filter(isFamily);
export const familyIds = (): string[] => familyMembers().map((m) => m.id);

const repoOf = (m: Member) => m.urls.repo ?? undefined;
const siteOf = (m: Member) => m.urls.site ?? `${SITE_URL}/`;

const appNode = (m: Member, description: string) => ({
  "@type": "SoftwareApplication",
  "@id": `${siteOf(m)}/#software`,
  name: m.name,
  url: siteOf(m),
  description,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web, iOS, Android",
  isAccessibleForFree: true,
  license: FSL_IDS.includes(m.id)
    ? "https://spdx.org/licenses/FSL-1.1-ALv2"
    : "https://www.apache.org/licenses/LICENSE-2.0",
  codeRepository: repoOf(m),
  publisher: { "@id": ORG_ID },
});

const codeNode = (m: Member, description: string) => ({
  "@type": "SoftwareSourceCode",
  "@id": `${siteOf(m)}/#source`,
  name: m.name,
  url: siteOf(m),
  description,
  programmingLanguage: LANGUAGE_OF[m.id],
  license: "https://www.apache.org/licenses/LICENSE-2.0",
  codeRepository: repoOf(m),
  publisher: { "@id": ORG_ID },
});

/** A product is an application, anything else in the family is source code. */
export const familyNode = (m: Member, description: string) =>
  m.group === "products" ? appNode(m, description) : codeNode(m, description);
