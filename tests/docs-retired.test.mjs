import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";

import { HOME_SECTIONS } from "../lib/home.ts";
import { PRODUCT_IDS } from "../lib/product-hosts.ts";
import { go } from "./helpers/redirects.mjs";

// The documentation hub left krizaka.com (krizaka-internal#8108): each library has its own site, the home links the four.
const LOCALES = ["fr", "en"];
const FRENCH = "fr-CA,fr;q=0.9,en;q=0.8";
const ENGLISH = "en-US,en;q=0.9";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** The addresses a browser asks for, each with where it goes. */
const landings = (path, to) => [
  [path, FRENCH, to("fr")],
  [path, "", to("fr")],
  [path, ENGLISH, to("en")],
  [`/fr${path}`, ENGLISH, to("fr")],
  [`/en${path}`, FRENCH, to("en")],
];

test("the hub leads to the libraries of the home in one hop", () => {
  for (const [path, language, to] of ["/docs", "/open-source"].flatMap((hub) =>
    landings(hub, (locale) => `/${locale}#libraries`),
  )) {
    assert.deepEqual(go(path, language), { to, status: 308 }, `${path} (${language})`);
    assert.equal(go(to.split("#")[0]), undefined, `${to} is a page, not a second hop`);
  }
  assert.ok(HOME_SECTIONS.includes("libraries"));
  assert.match(read("app/[locale]/page.tsx"), /<Section id="libraries"/);
  for (const folder of ["docs", "open-source"]) assert.ok(!existsSync(`app/[locale]/${folder}`), `${folder} came back`);
});

test("the Krizaka UI block page leads to its site", () => {
  for (const [path, to] of [
    ["/open-source/krizaka-ui", "https://ui.krizaka.com/"],
    ["/en/open-source/krizaka-ui", "https://ui.krizaka.com/"],
    ["/fr/open-source/krizaka-ui", "https://ui.krizaka.com/fr/"],
    ["/open-source/ui", "https://ui.krizaka.com/"],
    ["/en/open-source/ui", "https://ui.krizaka.com/"],
    ["/fr/open-source/ui", "https://ui.krizaka.com/fr/"],
  ])
    assert.deepEqual(go(path), { to, status: 308 }, path);
});

// Read in the other repositories (READMEs, profiles, package pages) on 2026-12-26: they keep these links.
const LINKED = {
  "/docs": "/fr#libraries",
  "/docs/ui": "https://ui.krizaka.com/",
  "/en/docs/ui": "https://ui.krizaka.com/",
  "/docs/java": "https://java.krizaka.com/",
  "/docs/verikora": "https://www.verikora.com/",
  "/en/docs/sovkora/ui": "https://www.sovkora.com",
  "/en/open-source": "/en#libraries",
  "/products": "/fr#products",
  "/en/products": "/en#products",
  "/en/products/sovkora": "https://www.sovkora.com",
  "/en/products/sovkora/demos": "https://www.sovkora.com",
  "/en/story": "/en/about",
};

test("the addresses linked from our repositories still land", () => {
  for (const [path, to] of Object.entries(LINKED)) {
    assert.deepEqual(go(path), { to, status: 308 }, path);
    if (to.startsWith("/")) {
      const [page, anchor] = to.replace(/^\/(fr|en)/, "").split("#");
      assert.ok(existsSync(`app/[locale]${page}/page.tsx`), `${to} is a page`);
      assert.ok(!anchor || HOME_SECTIONS.includes(anchor), `${to} is a section of the home`);
    }
  }
});

// The public sitemap of 2026-12-26 (v0.47.2), read before these pages replace it: search engines know these addresses.
const ONLINE = [
  ...["", "/changelog", "/contact", "/docs", "/open-source/krizaka-ui", "/privacy", "/services", "/story", "/terms"],
  ...["dossier-nadia", "dossier-sam", "dossier-theo", "montrer-son-travail"].map((film) => `/films/${film}`),
];
/** Gone with nothing in their place, on purpose (krizaka-internal#8104): they answer 404. */
const GONE = /^\/films\//;

test("every address the public sitemap lists is a page or leads to one, the films apart", () => {
  const isPage = (path) => existsSync(`app/[locale]${path}/page.tsx`);
  for (const [path, locale] of ONLINE.flatMap((address) => LOCALES.map((each) => [address, each]))) {
    const landing = go(`/${locale}${path}`);
    if (GONE.test(path)) {
      assert.ok(!landing && !isPage(path), `${path} answers 404`);
      continue;
    }
    assert.ok(landing ? landing.status === 308 : isPage(path), `/${locale}${path}`);
    if (landing?.to.startsWith("/")) assert.ok(isPage(landing.to.slice(3).split("#")[0]), `${path} goes to a page`);
  }
});

test("no snapshot of a product's manifest is kept", () => {
  const snapshots = readdirSync("lib").filter((file) => file.endsWith(".json"));
  assert.ok(snapshots.length > 0);
  for (const file of snapshots) {
    const { products } = JSON.parse(read(`lib/${file}`));
    for (const id of PRODUCT_IDS)
      assert.equal(products?.[id]?.npm, undefined, `lib/${file} holds what ${id} depends on`);
  }
  for (const file of [
    "package.json",
    "scripts/gen-fresh.mjs",
    "scripts/check-drift.mjs",
    ".github/workflows/drift.yml",
  ])
    assert.doesNotMatch(read(file), /product-manifests/, file);
});

test("the build asks GitHub for the hub's data no more", () => {
  const { dev, build, postinstall } = JSON.parse(read("package.json")).scripts;
  const run = [dev, build, postinstall, read("scripts/gen-fresh.mjs")].join("\n");
  assert.doesNotMatch(run, /org-stats|github-channels/);
  assert.match(run, /gen-registry-versions/, "llms.txt lists the published packages from it");
  for (const file of ["gen-org-stats.mjs", "gen-github-channels.mjs", "gen-product-manifests.mjs"])
    assert.ok(!existsSync(`scripts/${file}`), file);
});

test("the sitemap has no documentation page", async () => {
  const { default: sitemap } = await import("@/app/sitemap");
  const urls = sitemap().map(({ url }) => url);
  assert.ok(urls.length > 0);
  for (const url of urls) assert.doesNotMatch(url, /\/(?:docs|open-source)(?:\/|$)/);
});

test("the words of the hub are gone", () => {
  for (const locale of LOCALES) {
    const { contact, site } = JSON.parse(read(`messages/${locale}.json`));
    for (const key of ["openSource", "blocks"]) assert.equal(site[key], undefined, `${locale}: site.${key}`);
    assert.equal(contact?.channels, undefined, `${locale}: contact.channels`);
  }
});
