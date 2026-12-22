import { readFile } from "node:fs/promises";
import path from "node:path";
import snapshot from "./registry-versions.json";
import { summary } from "./npm-catalogue";
import { isOperatedPackage } from "./package-catalogue";
import { PRODUCT_IDS } from "./product-hosts";
import { getDictionary } from "./i18n";
import { renderLlmsText, type LlmsAbout, type LlmsFile } from "./llms-sections";
import { family } from "@krizaka/org";
import { AGENTS_ID, howWeBuild } from "./how-we-build";
import { PRODUCTS } from "./products";
import { SITE_URL } from "./site";
import { STACK } from "./stack";

/** The @krizaka packages as the registry says at build (version + first clause of the description), one per line: the open-source
    ones, as /open-source lists them (an operated product's own packages are not). */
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
  return lines.length ? lines.join("\n") : `- ${SITE_URL}/en/docs`;
}

/** One file, built from the home's own lists (lib/llms-sections.ts), in English: llms.txt is read by machines. */
export async function renderLlms(file: LlmsFile): Promise<string> {
  const about = JSON.parse(await readFile(path.join(process.cwd(), "content", "llms-about.json"), "utf8")) as LlmsAbout;
  const status = getDictionary("en").site.nav.status;
  const rust = family.find((m) => m.id === "rust");
  if (!rust?.urls.site) {
    throw new Error("llms: @krizaka/org carries no public site for Krizaka Rust");
  }
  const { name, siteUrl } = howWeBuild();
  return renderLlmsText(file, {
    siteUrl: SITE_URL,
    products: PRODUCTS,
    stack: STACK,
    agents: { id: AGENTS_ID, name, url: siteUrl },
    rust: { id: rust.id, name: rust.name, url: rust.urls.site },
    about,
    statusWord: (s) => status[s].label,
    packages: npmPackages(),
  });
}

export const LLMS_HEADERS = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" };
