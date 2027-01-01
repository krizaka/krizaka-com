import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { read } from "./helpers/source.mjs";
import { linksOf, renderAt, textOf } from "./helpers/render.mjs";

const { getDictionary } = await import("@/lib/i18n");
const { format } = await import("@/lib/i18n");
const { COMPANY } = await import("@/lib/site");

// The terms, the privacy policy and the changelog are pages one can read (krizaka-internal#8107): one column of text, the contents
// beside it. A test reads the page as a visitor gets it, in both languages.
const LOCALES = ["fr", "en"];
const PAGES = ["terms", "privacy"];
const pageOf = (page, locale) =>
  renderAt(`app/[locale]/${page}/page.tsx`, `/${locale}/${page}`, { params: Promise.resolve({ locale }) });
const headingsOf = (html, tag) =>
  [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "g"))].map(([one]) => textOf(one));
const ended = (title) => (/[.?!]$/.test(title) ? title : `${title}.`);

test("the terms and the privacy policy share one reading layout", async () => {
  for (const page of PAGES)
    for (const locale of LOCALES) {
      const where = `${locale} ${page}`;
      const html = await pageOf(page, locale);
      const { legal } = getDictionary(locale).site;
      const { title, sections } = legal[page];
      assert.deepEqual(headingsOf(html, "h1"), [ended(title)], where);
      assert.deepEqual(
        headingsOf(html, "h2"),
        sections.map((section) => ended(section.title)),
        `${where}: every section, in order`,
      );
      // The contents name every section and lead to it; they come before the text, and take the right column from 64rem.
      const contents = html.slice(html.indexOf("<aside"), html.indexOf("</aside>"));
      const anchors = linksOf(contents).map((link) => link.href);
      assert.equal(anchors.length, sections.length, where);
      for (const anchor of anchors) assert.ok(html.includes(` id="${anchor.slice(1)}"`), `${where}: ${anchor} exists`);
      assert.ok(html.indexOf("<aside") < html.indexOf("<article"), `${where}: the contents come first`);
      assert.match(contents, /<aside\b[^>]*\blg:col-start-2\b/, `${where}: on the right on a wide screen`);
      assert.match(html, /<article\b[^>]*max-w-\[34rem\]/, `${where}: the column of text`);
      // Every paragraph is there, whole.
      for (const paragraph of sections.flatMap((section) => section.paragraphs))
        assert.ok(
          html.includes(`${openingOf(paragraph)}${escaped(format(paragraph, COMPANY))}</p>`),
          `${where}: « ${paragraph.slice(0, 40)} »`,
        );
    }
  assert.match(read("app/components/LegalPage.tsx"), /<ReadingPage\b/);
});

/** A note, « * … », is set in small print under the paragraph it belongs to. */
const openingOf = (paragraph) =>
  paragraph.startsWith("* ") ? '<p class="-mt-2! text-body-sm text-fg-secondary">' : "<p>";
const escaped = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");

/* The digests of the title, the date and the sections, taken on `main` (baf5c09) before the new layout. Laying a legal text out
   again changes none of its words: only a ticket that changes the words may change a line here, and it says so.
   privacy: krizaka-internal#8625, the newsletter of the blog, no visit counted, and the security cookie of Cloudflare;
   krizaka-internal#8825, the same cookie on the blog, ui and java sites;
   krizaka-internal#8724, the visits of agents.krizaka.com. */
const DIGESTS = {
  fr: {
    terms: "f0361acaaefee841f34547eec7135f6b29721d0713ed61f997f3c9970833a249",
    privacy: "666ab722bb1dbbd393091aa07e8ff43b254379aae35acd53734a977bc924da41",
  },
  en: {
    terms: "816041e3f97a7f8e8f26556e250a94d9b232df7bb7063946abfde4ec54e82470",
    privacy: "2b9af5af103c7203444f45a3ae7f29e57bf17e0abc16552af5a9264b9e7a38c2",
  },
};

test("the legal texts are unchanged", () => {
  for (const locale of LOCALES) {
    const { legal } = JSON.parse(read(`messages/${locale}.json`)).site;
    for (const page of PAGES) {
      const { title, updated = legal.updated, sections } = legal[page];
      const digest = createHash("sha256")
        .update(JSON.stringify([title, updated, sections]))
        .digest("hex");
      assert.equal(digest, DIGESTS[locale][page], `${locale}: ${page}`);
    }
  }
});

test("the old anchors of the legal pages still lead to their sections", async () => {
  for (const locale of LOCALES) {
    const privacy = await pageOf("privacy", locale);
    for (const id of ["accounts", "privacy-officer"]) assert.ok(privacy.includes(` id="${id}"`), `${locale}: #${id}`);
    const terms = await pageOf("terms", locale);
    for (const index of getDictionary(locale).site.legal.terms.sections.keys())
      assert.ok(terms.includes(` id="section-${index + 1}"`), `${locale}: #section-${index + 1}`);
  }
});

test("the changelog wears the same frame: no way back, no line above its title, no drawn ground", async () => {
  for (const locale of LOCALES) {
    const html = await pageOf("changelog", locale);
    const { title } = getDictionary(locale).site.changelog;
    assert.deepEqual(headingsOf(html, "h1"), [ended(title)], locale);
    assert.doesNotMatch(html, /kz-hero-back|kz-eyebrow/, locale);
    assert.match(html, /\[&amp;_\[data-backdrop-layer\]\]:hidden/, `${locale}: the ground is off`);
  }
});
