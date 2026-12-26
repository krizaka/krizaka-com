import { PRODUCT_IDS, siteUrlOf } from "../lib/product-hosts.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { siteById } from "@krizaka/ui/sites";
import { existsSync, readFileSync } from "node:fs";
import { linksOf, renderAt } from "./helpers/render.mjs";

// The bar holds this site's own pages only; every other Krizaka site is in the footer's family strip (krizaka-internal#8101).
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const messages = (lang) => JSON.parse(read(`messages/${lang}.json`));
const squashed = (file) => read(file).replaceAll(/\s+/g, " ");
const { LIBRARIES, PRODUCTS } = await import("@/lib/family");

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
  for (const file of ["lib/nav.ts", "lib/footer.ts"]) assert.doesNotMatch(read(file), /["']\/products["']/, file);
  const sitemap = read("app/sitemap.ts");
  assert.doesNotMatch(sitemap, /"\/products"/);
  assert.doesNotMatch(read("lib/page-templates.ts"), /"\/products"/);
  for (const f of ["lib/llms-sections.ts"]) assert.doesNotMatch(read(f), /\/en\/products/, f);
});

test("the family: every product and every library is linked at its own site", () => {
  // A product is reached at its public address, its commercial www domain (@krizaka/org), never a code-name or dev host.
  for (const id of PRODUCT_IDS) assert.equal(PRODUCTS.find((p) => p.id === id)?.urls.site, siteUrlOf(id), id);
  // The bar and the footer of every Krizaka site read @krizaka/ui's list: the org's must agree with it.
  for (const { id, urls } of [...PRODUCTS, ...LIBRARIES].filter((m) => siteById(m.id)))
    assert.equal(siteById(id).url, urls.site, `@krizaka/ui/sites: ${id}`);
  assert.equal(siteById("krizaka").url, "https://www.krizaka.com");
});

test("the five products are in development (the checklists gate Dev preview: tests/dev-preview.test.mjs)", () => {
  assert.deepEqual(
    PRODUCTS.map((p) => [p.id, p.status]),
    ["sovkora", "verikora", "folioviv", "kridoc", "agents"].map((id) => [id, "development"]),
  );
});

test("no family switcher on www.krizaka.com: the family is in the footer, @krizaka/ui's SiteFooter, no copy here", () => {
  assert.doesNotMatch(read("app/components/SiteBar.tsx"), /NavBar\.(Family|Repo)/);
  assert.match(read("app/components/SiteFooter.tsx"), /@krizaka\/ui\/site-footer/);
  assert.ok(!existsSync(new URL("../app/components/FamilySwitcher.tsx", import.meta.url)), "FamilySwitcher came back");
  for (const lang of ["en", "fr"]) assert.equal(messages(lang).site.nav.family, undefined, `${lang}: site.nav.family`);
});
