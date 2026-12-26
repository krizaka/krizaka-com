import snapshot from "./registry-versions.json";
import { COMPANY_FACTS } from "./about";
import { APPLICATIONS, LIBRARIES, METHOD, sentenceOf, stateOf, type Member } from "./family";
import { getDictionary } from "./i18n";
import { LLMS_TEXTS, type LlmsInput } from "./llms-sections";
import { summary } from "./npm-catalogue";
import { SITE_PAGES } from "./og-pages";
import { isOperatedPackage } from "./package-catalogue";
import { PRODUCT_IDS } from "./product-hosts";
import { GITHUB_ORG_URL, SITE_URL } from "./site";

export type LlmsFile = keyof typeof LLMS_TEXTS;
export const LLMS_FILES = Object.keys(LLMS_TEXTS) as LlmsFile[];

/** The @krizaka packages as the registry says at build (version + first clause of the description), one per line: the open-source
    ones (an operated product's own packages are not). */
function npmPackages(): string {
  const data = snapshot as {
    npm?: Record<string, string>;
    npmMeta?: Record<string, { description?: string; repository?: string }>;
  };
  const lines = Object.entries(data.npm ?? {})
    .filter(([name]) => !isOperatedPackage(data.npmMeta, name, PRODUCT_IDS))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, version]) => {
      const about = data.npmMeta?.[name]?.description;
      const aside = about ? ` — ${summary(about)}` : "";
      return `- ${name}@${version}${aside}: https://www.npmjs.com/package/${name}`;
    });
  return lines.length ? lines.join("\n") : `- ${SITE_URL}/en#libraries`;
}

/** An address the org must give: the build stops on a member without it. */
function addressOf(member: Member, kind: "site" | "repo"): string {
  const url = member.urls[kind];
  if (!url) {
    throw new Error(`llms: @krizaka/org gives ${member.name} no ${kind}`);
  }
  return url;
}

const saidOf = (member: Member) => ({
  name: member.name,
  sentence: { en: sentenceOf(member, "en"), fr: sentenceOf(member, "fr") },
  site: addressOf(member, "site"),
});

/** One file, in English: it is read by machines. */
export function renderLlms(file: LlmsFile): string {
  const { site } = getDictionary("en");
  const { hero, state } = site.home;
  const input: LlmsInput = {
    siteUrl: SITE_URL,
    intro: [...hero.title, hero.lead],
    state,
    company: { ...COMPANY_FACTS, github: GITHUB_ORG_URL },
    products: APPLICATIONS.map((member) => ({ ...saidOf(member), state: stateOf(member, site) })),
    method: METHOD && saidOf(METHOD),
    libraries: LIBRARIES.map((member) => ({ ...saidOf(member), source: addressOf(member, "repo") })),
    pages: SITE_PAGES.map(({ path, words }) => ({ title: words(site).metaTitle, url: `${SITE_URL}/en${path}` })),
    packages: npmPackages(),
  };
  return LLMS_TEXTS[file](input);
}

export const LLMS_HEADERS = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" };
