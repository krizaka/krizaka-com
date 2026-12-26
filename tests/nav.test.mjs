import { siteUrlOf } from "../lib/product-hosts.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { siteById } from "@krizaka/ui/sites";
import { existsSync, readFileSync } from "node:fs";
import { PRODUCT_RECORDS, constString, records } from "./helpers/source.mjs";
import { PRODUCTS } from "../lib/products.ts";
import { linksOf, renderAt } from "./helpers/render.mjs";

// The bar holds this site's own pages only; every other Krizaka site is in the footer's family strip (krizaka-internal#8101).
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const messages = (lang) => JSON.parse(read(`messages/${lang}.json`));
const squashed = (file) => read(file).replaceAll(/\s+/g, " ");
const products = PRODUCT_RECORDS();
const motionSite = constString("lib/stack.ts", "LAB_SITE");
const stack = records("lib/stack.ts", "STACK")
  .filter((p) => p.url)
  .map(({ id, name, url }) => ({ id, name, url: url === "LAB_SITE" ? motionSite : url }));

test("the bar is Products, Services, About and Contact", async () => {
  const words = {
    fr: ["Produits", "Services", "À propos", "Contact"],
    en: ["Products", "Services", "About", "Contact"],
  };
  for (const locale of ["fr", "en"]) {
    const html = await renderAt("app/components/SiteBar.tsx", `/${locale}/services`);
    const [skip, brand, ...rest] = linksOf(html);
    assert.equal(skip.href, "#contenu");
    assert.deepEqual([brand.href, brand.text], [`/${locale}`, "Krizaka"], "the mark and the word lead home");
    const pages = rest.filter((l) => !["FR", "EN", "Français", "English"].includes(l.text));
    assert.deepEqual(
      pages.map((l) => [l.href, l.text, l.current]),
      [
        [`/${locale}#products`, words[locale][0], undefined],
        [`/${locale}/services`, words[locale][1], "page"],
        [`/${locale}/about`, words[locale][2], undefined],
        [`/${locale}/contact`, words[locale][3], undefined],
      ],
    );
    assert.doesNotMatch(html, /films|\/docs|github\.com|\/story/, "no film, no documentation, no repository, no story");
    const footer = await renderAt("app/components/SiteFooter.tsx", `/${locale}/about`);
    const about = linksOf(footer).filter((l) => l.href === `/${locale}/about`);
    assert.deepEqual(about, [{ href: `/${locale}/about`, text: words[locale][2], current: "page" }], "the footer too");
    assert.doesNotMatch(footer, /\/story|Notre histoire|Our story/, "« Notre histoire » is gone");
    // The accessible name of the home link starts with the word it shows.
    assert.match(messages(locale).site.menu.homeAria, /^Krizaka/, locale);
  }
});

test("the phone's panel has the links and the preferences of the bar", () => {
  const code = squashed("app/components/SiteBar.tsx");
  assert.equal(code.match(/\{links\.map\(/g)?.length, 2, "one list of links, drawn in the bar and in the panel");
  assert.match(code, /<NavBar\.MobilePreferences label=\{m\.preferences\}> \{theme\} \{language\} </);
});

test("every link to the products leads to the home's section, never to /products", () => {
  for (const file of ["lib/nav.ts", "lib/footer.ts", "app/[locale]/story/page.tsx"])
    assert.doesNotMatch(read(file), /["']\/products["']/, file);
  const sitemap = read("app/sitemap.ts");
  assert.doesNotMatch(sitemap, /"\/products"/);
  assert.doesNotMatch(read("lib/page-templates.ts"), /"\/products"/);
  for (const f of ["lib/llms-sections.ts"]) assert.doesNotMatch(read(f), /\/en\/products/, f);
});

test("the family: every product on its own site, the stack on its subdomains, and GitHub", () => {
  assert.deepEqual(
    products.map((p) => p.id),
    ["sovkora", "verikora", "folioviv", "kridoc"],
  );
  // A product is reached at its public address, its commercial www domain (@krizaka/org) — never a code-name or dev host.
  for (const p of products) {
    assert.equal(p.siteUrl, siteUrlOf(p.id), p.id);
  }
  assert.deepEqual(stack, [
    { id: "ui", name: "Krizaka UI", url: "https://ui.krizaka.com" },
    { id: "motion", name: "Krizaka Lab", url: "https://lab.krizaka.com" },
    { id: "java", name: "Krizaka Java", url: "https://java.krizaka.com" },
    { id: "ts", name: "Krizaka TypeScript", url: "https://ts.krizaka.com" },
  ]);
  // the family's own list is @krizaka/ui's: the site's stack must agree with it
  for (const s of stack.filter((x) => siteById(x.id)))
    assert.equal(siteById(s.id).url, s.url, `@krizaka/ui/sites: ${s.id}`);
  assert.equal(siteById("krizaka").url, "https://www.krizaka.com");
});

test("the products' statuses: all four in development (Sovkora left Dev preview on 2026-10-25; the checklists gate it: tests/dev-preview.test.mjs)", () => {
  const status = Object.fromEntries(PRODUCTS.map((p) => [p.id, p.status]));
  assert.deepEqual(status, {
    sovkora: "development",
    verikora: "development",
    folioviv: "development",
    kridoc: "development",
  });
});

test("no family switcher on www.krizaka.com: the family is in the footer, @krizaka/ui's SiteFooter, no copy here", () => {
  assert.doesNotMatch(read("app/components/SiteBar.tsx"), /NavBar\.(Family|Repo)/);
  assert.match(read("app/components/SiteFooter.tsx"), /@krizaka\/ui\/site-footer/);
  assert.ok(!existsSync(new URL("../app/components/FamilySwitcher.tsx", import.meta.url)), "FamilySwitcher came back");
  for (const lang of ["en", "fr"]) assert.equal(messages(lang).site.nav.family, undefined, `${lang}: site.nav.family`);
});
