import test from "node:test";
import assert from "node:assert/strict";

import { read } from "./helpers/source.mjs";
import { linksOf, renderAt, textOf } from "./helpers/render.mjs";

const { OFFERS, QUESTIONS, PROOF, SERVICES_SECTIONS } = await import("@/lib/services-page");
const { CONTACT_KINDS, presetForSource, validateContact } = await import("@/lib/contact");
const { BLOG, LIBRARIES, sentenceOf } = await import("@/lib/family");
const { getDictionary } = await import("@/lib/i18n");
const { BLOG_HOME } = await import("@/lib/site");

// « Krizaka Entreprise » (krizaka-internal#8105): two services in plain words, what they stand on, four questions and one action.
// A test reads the page as a visitor gets it, in both languages; the titles of the board are typed here.
const PAGE = "app/[locale]/services/page.tsx";
const LOCALES = ["fr", "en"];
const services = (locale) => renderAt(PAGE, `/${locale}/services`, { params: Promise.resolve({ locale }) });
const wordsOf = (locale) => getDictionary(locale).site.services;
const messagesOf = (locale) => JSON.parse(read(`messages/${locale}.json`)).site.services;
const mainOf = (html) => html.replace(/<script\b[\s\S]*?<\/script>/g, "");
const partsOf = (html) =>
  mainOf(html)
    .split(/(?=<h[12]\b)/)
    .slice(1);
const headingOf = (part) => textOf(part.split(/<\/h[12]>/, 1)[0]);
/** The section `id` of the page, without its heading. */
const partOf = (html, id) => partsOf(html)[SERVICES_SECTIONS.indexOf(id)];
const namesOf = (part) => [...part.matchAll(/<h3\b[^>]*>([\s\S]*?)<\/h3>/g)].map(([tag]) => textOf(tag));

test("the page has its five sections in the order of the board", async () => {
  const titles = {
    fr: [
      "Le logiciel de votre entreprise, bâti sur ce qui tourne déjà.",
      "Les deux volets de Krizaka Entreprise.",
      "Sur quoi cela repose.",
      "Questions fréquentes.",
      "Dites-nous ce que vous voulez construire.",
    ],
    en: [
      "Your company’s software, built on what already runs.",
      "The two parts of Krizaka Entreprise.",
      "What it stands on.",
      "Frequently asked questions.",
      "Tell us what you want to build.",
    ],
  };
  for (const locale of LOCALES)
    assert.deepEqual(partsOf(await services(locale)).map(headingOf), titles[locale], locale);
});

test("two offers and four questions, in both languages", async () => {
  assert.deepEqual([...OFFERS], ["modules", "maintenance"]);
  assert.deepEqual([...QUESTIONS], ["scope", "code", "stack", "start"]);
  for (const locale of LOCALES) {
    const { offers, faq } = wordsOf(locale);
    assert.deepEqual(Object.keys(offers), [...OFFERS], `${locale}: no word of a retired offer`);
    assert.deepEqual(Object.keys(faq.items), [...QUESTIONS], `${locale}: no word of a retired question`);
    const html = await services(locale);
    assert.deepEqual(
      namesOf(partOf(html, "offers")),
      OFFERS.map((id) => offers[id].name),
      locale,
    );
    for (const id of OFFERS) {
      assert.equal(offers[id].features.length, 3, `${locale}: ${id} says what you get in a few lines`);
      for (const line of [offers[id].hook, ...offers[id].features]) assert.ok(textOf(html).includes(line), line);
    }
    const asked = [...partOf(html, "questions").matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>/g)].map(([tag]) => textOf(tag));
    assert.deepEqual(
      asked,
      QUESTIONS.map((id) => faq.items[id].q),
      locale,
    );
    assert.doesNotMatch(textOf(html), /\{license\}/, `${locale}: the licence is filled in`);
  }
});

test("what it stands on is the libraries and the blog", async () => {
  assert.deepEqual(
    PROOF.map((member) => member.id),
    ["ui", "java", "ts", "blog"],
  );
  for (const member of PROOF) assert.ok(LIBRARIES.includes(member) || member === BLOG, `${member.id}: not a product`);
  for (const locale of LOCALES) {
    const part = partOf(await services(locale), "proof");
    assert.deepEqual(
      linksOf(part).map((link) => link.href),
      PROOF.map((member) => (member === BLOG ? BLOG_HOME[locale] : member.urls.site)),
      `${locale}: their sites, never a repository`,
    );
    for (const member of PROOF.filter((one) => one !== BLOG))
      assert.ok(textOf(part).includes(sentenceOf(member, locale)), `${locale}: ${member.id} says the org's sentence`);
  }
});

test("no line describes a product's hosting", async () => {
  const hosted =
    /Sovkora|vos serveurs|votre serveur|your (?:own )?servers?|héberg|\bhost(?:ed|ing)?\b|on[- ]prem|chez vous|self-host|IA souveraine|sovereign AI/i;
  for (const sample of ["Sovkora installé chez vous", "hébergé au Canada", "on your servers"])
    assert.match(sample, hosted, "the rule catches what it is for");
  for (const locale of LOCALES) {
    assert.doesNotMatch(JSON.stringify(messagesOf(locale)), hosted, locale);
    assert.doesNotMatch(await services(locale), hosted, `${locale}: the page and its data`);
  }
  const line = read("lib/llms-sections.ts")
    .split("\n")
    .find((one) => one.includes("/en/services"));
  assert.doesNotMatch(line, hosted, "llms.txt");
});

test("the page counts nothing", async () => {
  for (const locale of LOCALES) {
    // The licence « Apache-2.0 » is a name, not a count.
    assert.doesNotMatch(textOf(mainOf(await services(locale))).replaceAll("Apache-2.0", ""), /\d/, locale);
    assert.doesNotMatch(JSON.stringify(messagesOf(locale)), /\d/, `${locale}: no figure in a message`);
  }
  assert.doesNotMatch(read(PAGE), /registry-versions|org-stats|figure-floor/, "no count is read at build");
});

test("the one action is the contact form with the « business » kind preselected", async () => {
  assert.ok(CONTACT_KINDS.includes("business"));
  assert.equal(presetForSource("services").kind, "business");
  for (const locale of LOCALES) {
    const actions = linksOf(await services(locale)).filter((link) => link.href.includes("/contact"));
    assert.deepEqual(
      actions.map((link) => link.href),
      Array(2).fill(`/${locale}/contact?topic=business&amp;source=services`),
      `${locale}: the first screen and the closing lead to one place`,
    );
    assert.equal(new Set(actions.map((link) => link.text)).size, 1, `${locale}: one action, one label`);
    assert.ok(getDictionary(locale).site.contactForm.topics.business, `${locale}: the business kind is worded`);
  }
});

test("a message with the Entreprise topic is accepted", () => {
  const r = validateContact({
    name: "Eric",
    email: "eric@example.com",
    topic: "enterprise",
    message: "We need a module for our intake forms.",
    locale: "en",
  });
  assert.equal(r.ok, true);
});

test("the described service covers the two offers", async () => {
  for (const locale of LOCALES) {
    const html = await services(locale);
    const [, raw] = /<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/.exec(html);
    const node = JSON.parse(raw);
    const { eyebrow, lead, offers } = wordsOf(locale);
    assert.equal(node["@type"], "Service");
    assert.equal(node.name, eyebrow, locale);
    assert.equal(node.description, lead, locale);
    assert.deepEqual(
      node.serviceType,
      OFFERS.map((id) => offers[id].name),
      locale,
    );
    assert.match(node.provider["@id"], /#organization$/, "the Organization provides it");
    assert.ok(!("offers" in node) && !("price" in node), "no price node");
  }
});

test("the page is in the bar, the footer, the sitemap and llms.txt, and its title says the two services", async () => {
  assert.match(read("lib/page-templates.ts"), /"\/services": "longform"/);
  assert.match(read("lib/nav.ts"), /\{ id: "services", href: "\/services" \}/);
  assert.match(read("lib/footer.ts"), /href: "\/services"/);
  assert.match(read("app/sitemap.ts"), /"\/services"/);
  assert.match(read("lib/llms-sections.ts"), /\{\{SITE_URL\}\}\/en\/services/);
  const { generateMetadata } = await import(`@/${PAGE}`);
  const titles = {
    fr: "Krizaka Entreprise : modules sur mesure et maintenance",
    en: "Krizaka Entreprise: custom modules and maintenance",
  };
  for (const locale of LOCALES) {
    const { title, description } = await generateMetadata({ params: Promise.resolve({ locale }) });
    const said = typeof title === "string" ? title : title.absolute;
    assert.equal(said.replaceAll(/\s/g, " "), titles[locale], locale);
    assert.equal(description, wordsOf(locale).lead, `${locale}: the page's lead`);
  }
});

// Founder, 2026-11-03: « politique Apple : les gens ont besoin de nous, on les laisse venir ». No price of any kind on /services:
// no amount, no « à partir de », no tiers, no « sur devis » / « on quote »: the words of the page, its metadata and its llms line.
const PRICE_WORDS =
  /\d[\d\s.,]*\s?(\$|€|CAD|USD|CA\$)|\$\s?\d|à partir de|from CA|starting at|from \$|devis|quote|\btier|forfait|tarif|pricing|\bprice|\bprix|coûte|cost\b|\{floor/i;

test("/services shows no price of any kind, no « sur devis » and no « on quote », in both languages", async () => {
  for (const locale of LOCALES) {
    assert.doesNotMatch(JSON.stringify(messagesOf(locale)), PRICE_WORDS, `${locale}: site.services`);
    assert.doesNotMatch(textOf(await services(locale)), PRICE_WORDS, `${locale}: the page`);
    assert.doesNotMatch(getDictionary(locale).site.nav.services?.desc ?? "", PRICE_WORDS, `${locale}: nav entry`);
  }
  const llms = read("lib/llms-sections.ts")
    .split("\n")
    .filter((line) => line.includes("/services"));
  assert.ok(llms.length > 0);
  assert.doesNotMatch(llms.join("\n"), PRICE_WORDS, "llms.txt");
});
