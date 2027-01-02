import assert from "node:assert/strict";
import { test } from "node:test";
import { family, org } from "@krizaka/org";

import { read } from "./helpers/source.mjs";
import { linksOf, renderAt, textOf } from "./helpers/render.mjs";

const { ABOUT_SECTIONS, COMPANY_FACTS, FOUNDER, PRODUCTS_STATE } = await import("@/lib/about");
const { getDictionary } = await import("@/lib/i18n");

// « À propos » (krizaka-internal#8103): who publishes the site, where the name comes from, what is next. A test reads the page
// as a visitor gets it, in both languages; the titles of the board are typed here, the facts are the org's.
const PAGE = "app/[locale]/about/page.tsx";
const LOCALES = ["fr", "en"];
const about = (locale) => renderAt(PAGE, `/${locale}/about`, { params: Promise.resolve({ locale }) });
const wordsOf = (locale) => getDictionary(locale).site.about;
const messagesOf = (locale) => JSON.parse(read(`messages/${locale}.json`)).site.about;
const linesOf = (node) => (typeof node === "string" ? [node] : Object.values(node).flatMap(linesOf));
const keysOf = (node, path = "") =>
  typeof node === "string" ? [path] : Object.entries(node).flatMap(([key, value]) => keysOf(value, `${path}.${key}`));

/** The page cut at its headings: the first screen, then one piece per section title. */
const partsOf = (html) => html.split(/(?=<h[12]\b)/).slice(1);
const headingOf = (part) => textOf(part.split(/<\/h[12]>/, 1)[0]);
const partOf = (html, title) => partsOf(html).find((part) => headingOf(part) === title);
/** The pairs of a `DescriptionList`, as a reader hears them. */
const pairsOf = (part) =>
  Object.fromEntries(
    part
      .split("<dt")
      .slice(1)
      .map((piece) => {
        const [term, details] = piece.split("</dt>");
        return [textOf(`<dt${term}`), textOf(details.split("</dd>", 1)[0])];
      }),
  );

test("the page has its seven sections in the order of the board", async () => {
  assert.deepEqual([...ABOUT_SECTIONS], ["hero", "company", "question", "name", "work", "next", "closing"]);
  const titles = {
    fr: [
      "À propos de Krizaka.",
      "L’entreprise.",
      "Tout est parti d’une question.",
      "D’où vient le nom.",
      "Nous travaillons avec des agents.",
      "La suite.",
      "Dites-nous ce que vous voulez construire.",
    ],
    en: [
      "About Krizaka.",
      "The company.",
      "We started from one question.",
      "Where the name comes from.",
      "We work with agents.",
      "What comes next.",
      "Tell us what you want to build.",
    ],
  };
  for (const locale of LOCALES) assert.deepEqual(partsOf(await about(locale)).map(headingOf), titles[locale], locale);
});

test("the company's facts come from the org", async () => {
  assert.deepEqual(COMPANY_FACTS, {
    legalName: org.company.legalName,
    neq: org.company.neq,
    place: `${org.company.city} (${org.company.region})`,
  });
  for (const locale of LOCALES) {
    const { company } = wordsOf(locale);
    const pairs = pairsOf(partOf(await about(locale), company.title));
    for (const [fact, value] of Object.entries(COMPANY_FACTS))
      assert.equal(pairs[company[fact]], value, `${locale}: ${fact}`);
    const typed = JSON.stringify(messagesOf(locale));
    for (const value of [org.company.legalName, org.company.neq, org.company.city])
      assert.ok(!typed.includes(value), `${locale}: « ${value} » is typed in a message`);
  }
  assert.ok(!read("lib/about.ts").includes(org.company.neq));
});

test("the founder is named in the company's facts", async () => {
  const terms = { fr: "Fondateur", en: "Founder" };
  for (const locale of LOCALES) {
    const html = await about(locale);
    assert.equal(pairsOf(partOf(html, wordsOf(locale).company.title))[terms[locale]], "Oussama Abid", locale);
    assert.equal(textOf(html).split(FOUNDER).length, 2, `${locale}: once, in its row`);
  }
});

test("the state of the products is the org's", async () => {
  assert.ok(org.products.length > 0);
  for (const product of org.products) assert.equal(product.status, PRODUCTS_STATE, `${product.name} moved on`);
  for (const locale of LOCALES) {
    const { site } = getDictionary(locale);
    const pairs = pairsOf(partOf(await about(locale), site.about.company.title));
    assert.equal(
      pairs[site.about.company.state],
      site.home.state.join(" "),
      `${locale}: the two sentences of the home`,
    );
  }
});

test("the company is not described by the audience of one product", () => {
  for (const locale of LOCALES) {
    const { site } = getDictionary(locale);
    for (const words of [site.about.lead, site.manifest.description, site.home.hero.lead])
      assert.doesNotMatch(words, /immeuble|property|building manager/i, `${locale}: « ${words} »`);
  }
});

test("the page says no person's name outside the founder's row, in both languages", async () => {
  assert.deepEqual(keysOf(messagesOf("en")), keysOf(messagesOf("fr")), "the same lines in both languages");
  for (const locale of LOCALES) {
    for (const line of linesOf(messagesOf(locale))) assert.ok(line.trim(), locale);
    const said = textOf(await about(locale)).replace(FOUNDER, "");
    assert.doesNotMatch(said, /\b(?:Oussama|Abid)\b/i, locale);
    assert.doesNotMatch(said, /[—–!]/, `${locale}: a long dash or an exclamation`);
    assert.doesNotMatch(said, /\{\w+\}/, `${locale}: every placeholder is filled`);
  }
});

test("the Arabic word says its language and its direction", async () => {
  for (const locale of LOCALES) {
    const html = await about(locale);
    assert.equal(html.match(/كراسة/g)?.length, 1, `${locale}: once, in its sentence`);
    assert.match(html, /korassa, <span lang="ar" dir="rtl">كراسة<\/span>,/, locale);
    assert.doesNotMatch(html, /&lt;b&gt;/, `${locale}: no mark-up is read aloud`);
  }
});

test("the links follow the reader's language", async () => {
  // The two addresses that answer: the blog has no /en.
  const blogOf = { fr: "https://blog.krizaka.com/fr/", en: "https://blog.krizaka.com/" };
  const siteOf = (id) => family.find((member) => member.id === id).urls.site;
  for (const locale of LOCALES) {
    const { site } = getDictionary(locale);
    const { company, work, blog } = site.about;
    assert.deepEqual(
      linksOf(await about(locale)).map(({ href, text }) => [href, text]),
      [
        [`/${locale}/privacy`, company.lawLink],
        [siteOf("agents"), work.link],
        [blogOf[locale], blog.link],
        [`/${locale}/contact?source=about`, site.home.hero.action],
      ],
      locale,
    );
  }
});

test("the page is in the sitemap", async () => {
  const { default: sitemap } = await import("@/app/sitemap");
  const urls = sitemap().map((entry) => entry.url);
  for (const locale of LOCALES)
    assert.equal(urls.filter((url) => url === `https://www.krizaka.com/${locale}/about`).length, 1, locale);
});

// Safari takes a list without a marker (`list-style: none`) for a layout and drops its role; an empty marker keeps it.
test("a list without a bullet is still a list in Safari", async () => {
  const lists = (await about("fr")).match(/<[ou]l\b[^>]*>/g);
  assert.equal(lists.length, 1);
  for (const list of lists) {
    assert.ok(!list.includes("list-none"), list);
    assert.ok(list.includes("list-[&#x27;&#x27;]"), list);
  }
});

test("the page is static and draws no figure", async () => {
  assert.doesNotMatch(read(PAGE), /"use client"|useEffect|setInterval/);
  for (const locale of LOCALES) {
    const html = await about(locale);
    assert.doesNotMatch(html, /<(?:img|figure|video|audio|canvas|iframe)\b/, locale);
    assert.equal(
      html.split("<script").length,
      html.split('<script type="application/ld+json"').length,
      `${locale}: data only`,
    );
  }
});
