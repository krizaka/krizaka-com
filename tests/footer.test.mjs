import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { linksOf, renderAt } from "./helpers/render.mjs";

// The footer (krizaka-internal#8101): the family's strip, this site's own pages in the reader's language, then one line with the
// company's legal identity, its legal pages and its accounts, read from @krizaka/org.
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const messages = (lang) => JSON.parse(read(`messages/${lang}.json`));
const footer = read("app/components/SiteFooter.tsx");

test("the footer's own row is this site's pages, named in both languages; no column, no version, no repository", async () => {
  const words = {
    fr: ["Nos services", "À propos", "Journal des changements", "Contact"],
    en: ["Our services", "About", "Changelog", "Contact"],
  };
  for (const locale of ["fr", "en"]) {
    const html = await renderAt("app/components/SiteFooter.tsx", `/${locale}`);
    const [, row] = /<nav[^>]*data-own-links[^>]*>(.*?)<\/nav>/s.exec(html);
    assert.deepEqual(
      linksOf(row).map((l) => l.text),
      words[locale],
    );
    assert.doesNotMatch(html, /github\.com|>v\d+\.\d+/, "no repository, no version");
  }
  // No « A Technologies Krizaka company » line beside the legal identity: the company is named once.
  for (const l of ["en", "fr"]) assert.equal(messages(l).site.footer.signature, undefined, l);
});

test("« À propos » took the place of « Notre histoire » in the footer's words", () => {
  for (const [locale, label] of Object.entries({ fr: "À propos", en: "About" })) {
    assert.equal(messages(locale).site.footer.about, label);
    assert.equal(messages(locale).site.footer.story, undefined, locale);
  }
});

// One footer, one contentinfo: the locale layout renders it once, outside every page's <main>; no page, template or
// component renders a second one (a footer inside <main> is not a landmark, and a page footer under the layout's doubles it).
import { readdirSync, statSync } from "node:fs";

const walk = (dir) =>
  readdirSync(new URL(`../${dir}/`, import.meta.url)).flatMap((name) => {
    const rel = `${dir}/${name}`;
    return statSync(new URL(`../${rel}`, import.meta.url)).isDirectory() ? walk(rel) : [rel];
  });

test("the locale layout renders the footer once, after the page and outside any <main>", () => {
  const layout = read("app/[locale]/layout.tsx");
  assert.equal(layout.match(/<SiteFooter \/>/g)?.length, 1);
  assert.ok(layout.indexOf("{children}") < layout.indexOf("<SiteFooter />"));
  assert.doesNotMatch(layout, /<main/);
});

test("no page renders a footer of its own", () => {
  const offenders = walk("app")
    .filter(
      (file) => /\.tsx$/.test(file) && file !== "app/components/SiteFooter.tsx" && file !== "app/[locale]/layout.tsx",
    )
    .filter((file) => /<SiteFooter\b|<FamilyFooter\b|<footer\b/.test(read(file)));
  assert.deepEqual(offenders, []);
});

test("the footer is @krizaka/ui's one SiteFooter, never columns typed in the component", () => {
  assert.equal(footer.match(/<LibraryFooter(?=[\s>])/g)?.length, 1);
  assert.match(footer, /columns: \[\]/);
  assert.doesNotMatch(footer, /<LibraryFooter\.Column/);
});

// check-arrival.mjs clicks every internal footer link and waits for its path: a link whose address answers 308 never
// arrives (com#561: « All of open source » pointed at /open-source, which goes to /docs).
test("no internal footer link is the source of a redirect", async () => {
  const { FOOTER_LINKS } = await import("../lib/footer.ts");
  const { PAGE_TEMPLATES } = await import("../lib/page-templates.ts");
  const { uiRedirects } = await import("../lib/ui-redirects.ts");
  const { org } = await import("@krizaka/org");
  const sources = new Set(uiRedirects().map((r) => r.source.replace(":locale(en)?", "en")));
  for (const href of [...FOOTER_LINKS.map((l) => l.href), ...org.footer.legal.map((l) => `/${l.id}`)]) {
    assert.ok(href in PAGE_TEMPLATES, `${href} is a page of this site`);
    assert.notEqual(PAGE_TEMPLATES[href], "redirect", href);
    assert.ok(!sources.has(`/en${href}`) && !sources.has(`/fr${href}`), `${href} redirects`);
  }
});

// Krizaka's accounts (krizaka-internal#365, #3141) and their glyphs, one each (krizaka-ui#1065): the address is @krizaka/org's
// (`org.links.social`), never typed in this site.
test("the footer draws the org's four accounts, each with its own glyph", async () => {
  const { org } = await import("@krizaka/org");
  const html = await renderAt("app/components/SiteFooter.tsx", "/fr");
  assert.deepEqual(
    org.links.social.map((s) => s.id),
    ["instagram", "facebook", "youtube", "linkedin"],
  );
  const drawings = org.links.social.map((s) => {
    const link = [...html.matchAll(/<a\b.*?<\/a>/gs)].find(([a]) => a.includes(`href="${s.url}"`));
    assert.ok(link, `${s.id} is linked to the org's address`);
    const icon = /data-kz-icon="(\w+)"/.exec(link[0]);
    assert.match(icon?.[1].toLowerCase() ?? "", new RegExp(s.id), `${s.id} draws its own glyph`);
    return icon[1];
  });
  assert.equal(new Set(drawings).size, org.links.social.length, "one distinct glyph per account");
  assert.doesNotMatch(footer + read("lib/footer.ts"), /instagram\.com|linkedin\.com/);
});
