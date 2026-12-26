import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { family, org } from "@krizaka/org";

import { importsOf, read } from "./helpers/source.mjs";
import { linksOf, renderAt, textOf } from "./helpers/render.mjs";
import { createFetcher } from "../scripts/registry-fetch-lib.mjs";

const { HOME_SECTIONS } = await import("@/lib/home");
const { LIBRARIES, PRODUCTS, sentenceOf } = await import("@/lib/family");
const { getDictionary } = await import("@/lib/i18n");
const { productRedirects } = await import("@/lib/product-redirects");

// The home (krizaka-internal#8102): who Krizaka works for, its products, what carries them, the offer for companies. A test
// reads the page as a visitor gets it, in both languages; the words of the ticket are typed here, the facts are the org's.
const PAGE = "app/[locale]/page.tsx";
const LOCALES = ["fr", "en"];
const home = (locale) => renderAt(PAGE, `/${locale}`, { params: Promise.resolve({ locale }) });
const wordsOf = (locale) => getDictionary(locale).site.home;
const messagesOf = (locale) => JSON.parse(read(`messages/${locale}.json`)).site.home;

/** The words the home itself says; the rest of `site.home` is /story's and the watch pages' (krizaka-internal#8103, #8104). */
const spoken = (locale) => {
  const { hero, state, products, libraries, services, ways, closing } = messagesOf(locale);
  const own = {
    hero: [hero.eyebrow, hero.title, hero.lead, hero.action],
    products: [products.title, products.label],
  };
  return JSON.stringify({ ...own, state, libraries, services, ways, closing });
};

/** The home cut at the headings: the first screen, then one piece per section title. */
const partsOf = (html) => html.split(/(?=<h[12]\b)/).slice(1);
const partOf = (html, title) => partsOf(html).find((part) => textOf(part.split(/<\/h[12]>/, 1)[0]) === title);
/** The rows of the list named `label`: one per member of the family. */
const rowsOf = (html, label) => {
  const list = html.split(`<ul aria-label="${label}"`)[1].split("</ul>", 1)[0];
  return list.split("<li").slice(1);
};

test("the home has its six sections in the order of the board", async () => {
  assert.deepEqual([...HOME_SECTIONS], ["hero", "products", "libraries", "services", "ways", "closing"]);
  const titles = {
    fr: [
      "Nos produits.",
      "Ce qui nous porte est ouvert.",
      "Pour les entreprises : Krizaka Entreprise.",
      "Notre façon de travailler.",
      "Dites-nous ce que vous voulez construire.",
    ],
    en: [
      "Our products.",
      "What we stand on is open.",
      "For companies: Krizaka Entreprise.",
      "How we work.",
      "Tell us what you want to build.",
    ],
  };
  for (const locale of LOCALES) {
    const words = wordsOf(locale);
    const wanted = HOME_SECTIONS.slice(1).map((id) => words[id].title);
    const plain = HOME_SECTIONS.slice(1).map((id) => messagesOf(locale)[id].title);
    assert.deepEqual(plain, titles[locale], `${locale}: the titles of the board`);
    const drawn = partsOf(await home(locale)).map((part) => textOf(part.split(/<\/h[12]>/, 1)[0]));
    assert.deepEqual(drawn.slice(1), wanted, `${locale}: the page draws them in that order`);
  }
});

test("the first screen says for whom, and that sign-up is closed", async () => {
  const board = {
    fr: {
      title: ["Des logiciels pour les entreprises d'ici.", "Faits à Montréal."],
      lead: "Pour les gestionnaires d'immeubles et les petites entreprises.",
      state: ["Nos produits sont en développement.", "Les inscriptions sont fermées."],
    },
    en: {
      title: ["Software for local businesses.", "Made in Montréal."],
      lead: "For property managers and small businesses.",
      state: ["Our products are in development.", "Sign-up is closed."],
    },
  };
  for (const locale of LOCALES) {
    const { hero, state } = messagesOf(locale);
    assert.deepEqual({ title: hero.title, lead: hero.lead, state }, board[locale], `${locale}: the words of the board`);
    const words = wordsOf(locale);
    const [first] = partsOf(await home(locale));
    const said = textOf(first);
    for (const sentence of [...words.hero.title, words.hero.lead, ...words.state])
      assert.ok(said.includes(sentence), `${locale}: the first screen says « ${sentence} »`);
  }
});

test("the first screen has one action", async () => {
  for (const locale of LOCALES) {
    const html = await home(locale);
    const [first] = partsOf(html);
    const action = { href: `/${locale}/contact?source=home`, text: wordsOf(locale).hero.action, current: undefined };
    assert.deepEqual(linksOf(first), [action], `${locale}: the contact form, and nothing else`);
    assert.doesNotMatch(first, /<button\b/, `${locale}: no second action`);
    assert.deepEqual(linksOf(partsOf(html).at(-1)), [action], `${locale}: the closing repeats it`);
  }
});

test("the four products and Krizaka Agents come from the org with their site", async () => {
  const names = ["Sovkora", "Verikora", "Folioviv", "Kridoc", "Krizaka Agents"];
  assert.deepEqual(
    PRODUCTS.map((member) => member.name),
    names,
  );
  for (const locale of LOCALES) {
    const rows = rowsOf(await home(locale), wordsOf(locale).products.label);
    assert.equal(rows.length, PRODUCTS.length);
    for (const [i, member] of PRODUCTS.entries()) {
      const said = textOf(`<li${rows[i]}`);
      assert.ok(said.startsWith(member.name), `${locale}: row ${i + 1} is ${member.name}`);
      assert.ok(said.includes(sentenceOf(member, locale)), `${locale}: ${member.name} says the org's sentence`);
      // Krizaka Agents is the method the products are built with: no word announces it as a product to come.
      const state = locale === "fr" ? "En développement." : "In development.";
      assert.equal(said.includes(state), member.id !== "agents", `${locale}: ${member.name}, its state`);
      assert.match(
        rows[i],
        /<div class="[^"]*\btext-body-sm text-fg-secondary\b/,
        `${locale}: its state is small and quiet`,
      );
      assert.match(rows[i], /<svg\b/, `${locale}: ${member.name} has its mark`);
      const host = new URL(member.urls.site).host.replace("www.", "");
      assert.deepEqual(linksOf(rows[i]), [{ href: member.urls.site, text: host, current: undefined }]);
    }
  }
});

test("the list says it holds the products and the method", async () => {
  const names = { fr: "Les produits et la méthode de Krizaka", en: "Krizaka’s products and method" };
  for (const locale of LOCALES) assert.ok((await home(locale)).includes(`aria-label="${names[locale]}"`), locale);
});

test("no product row links its code", async () => {
  const forge = new URL(family.find((member) => member.kind === "github").urls.site).host;
  for (const locale of LOCALES) {
    const rows = rowsOf(await home(locale), wordsOf(locale).products.label);
    for (const { href } of rows.flatMap(linksOf)) {
      assert.notEqual(new URL(href).host, forge, `${locale}: ${href}`);
    }
  }
});

test("the four libraries link their site and their source", async () => {
  assert.deepEqual(
    LIBRARIES.map((member) => member.name),
    ["Krizaka UI", "Krizaka Java", "Krizaka TypeScript", "Krizaka Rust"],
  );
  for (const locale of LOCALES) {
    const { site } = getDictionary(locale);
    const html = await home(locale);
    const rows = rowsOf(html, site.home.libraries.label);
    assert.equal(rows.length, LIBRARIES.length);
    for (const [i, member] of LIBRARIES.entries()) {
      const said = textOf(`<li${rows[i]}`);
      assert.ok(said.startsWith(member.name) && said.includes(sentenceOf(member, locale)), `${locale}: ${said}`);
      assert.deepEqual(linksOf(rows[i]), [
        { href: member.urls.site, text: new URL(member.urls.site).host.replace("www.", ""), current: undefined },
        { href: member.urls.repo, text: site.products.source, current: undefined },
      ]);
      const name = /aria-label="([^"]*)"/.exec(rows[i])[1];
      assert.ok(name.includes(member.name), `${locale}: « ${name} » says whose code it is`);
    }
    const lead = textOf(partOf(html, site.home.libraries.title));
    assert.ok(lead.includes(org.company.license), `${locale}: the licence is the org's`);
    assert.doesNotMatch(messagesOf(locale).libraries.lead, /Apache/, `${locale}: never typed`);
  }
});

test("the home counts nothing", async () => {
  for (const locale of LOCALES) {
    const said = spoken(locale);
    assert.doesNotMatch(said, /\{(?:count|npm|downloads|repositories)\}/, `${locale}: no figure read at build`);
    assert.doesNotMatch(said, /téléchargements|downloads|dépôts|repositories|paquets|packages/i, locale);
    const digits = said.replace(/Loi 25|Law 25/, "").match(/\d+/g);
    assert.equal(digits, null, `${locale}: no number but the law's`);
  }
  const loads = importsOf(PAGE).map((i) => i.from);
  for (const figures of ["@/lib/package-catalogue", "@/lib/org-data", "@/lib/ui-facts", "@krizaka/ui/number-ticker"])
    assert.ok(!loads.includes(figures), `the page loads ${figures}`);
});

test("the servers are in Canada, as the deployment files say", async () => {
  const sentence = {
    fr: "Ce site et Verikora tournent sur des serveurs au Canada.",
    en: "This site and Verikora run on servers in Canada.",
  };
  for (const locale of LOCALES)
    assert.ok(messagesOf(locale).ways.rows.includes(sentence[locale]), `${locale}: the sentence this test holds`);
  const region = (yaml) => yaml.match(/^region:\s*(\S+)/m)?.[1];
  assert.equal(region(read("deploy/digitalocean/app.yaml")), "tor", "krizaka-com leaves Canada");
  const url = "https://raw.githubusercontent.com/krizaka/verikora/main/deploy/digitalocean/dev.app.yaml";
  // GitHub answers 503 now and then: the site's own reader asks again, and throws when the file is really gone.
  assert.equal(region(await createFetcher({ baseDelayMs: 500 })(url, "text")), "tor", "verikora leaves Canada");
});

test("the old products address lands on the products section", async () => {
  const rules = productRedirects().filter((rule) => /\/products$/.test(rule.source));
  assert.ok(rules.length > 0);
  for (const { destination } of rules) {
    const [, anchor] = destination.split("#");
    for (const locale of LOCALES) assert.match(await home(locale), new RegExp(`\\bid="${anchor}"`), destination);
  }
});

test("the four sentences of our way are the board's", async () => {
  const rows = {
    fr: [
      "Krizaka est une entreprise montréalaise, soumise à la Loi 25.",
      "Chaque mot existe en français et en anglais.",
      "Ce site et Verikora tournent sur des serveurs au Canada.",
      "Verikora lit des faits dans le fichier, sans score et sans verdict sur une personne.",
    ],
    en: [
      "Krizaka is a Montréal company, subject to Québec's Law 25.",
      "Every word exists in French and English.",
      "This site and Verikora run on servers in Canada.",
      "Verikora reads facts off the file, with no score and no verdict on a person.",
    ],
  };
  for (const locale of LOCALES) {
    assert.deepEqual(messagesOf(locale).ways.rows, rows[locale], locale);
    const drawn = textOf(partOf(await home(locale), wordsOf(locale).ways.title));
    for (const sentence of wordsOf(locale).ways.rows) assert.ok(drawn.includes(sentence), `${locale}: ${sentence}`);
  }
});

test("Krizaka Entreprise is two parts and one link to /services, with no price", async () => {
  for (const locale of LOCALES) {
    const words = wordsOf(locale).services;
    const part = partOf(await home(locale), words.title);
    const said = textOf(part);
    for (const { title, line } of Object.values(words.parts))
      assert.ok(said.includes(title) && said.includes(line), `${locale}: ${title}`);
    assert.equal(Object.keys(words.parts).length, 2);
    assert.deepEqual(linksOf(part), [{ href: `/${locale}/services`, text: words.cta, current: undefined }]);
    assert.doesNotMatch(said, /\$|€|\bprix\b|\bprice\b/i, locale);
  }
});

// krizaka-internal#3243: the home is the company's page, it plays nothing and moves nothing on its own.
test("the home is static: no film, no carousel, no timer, no script of its own", async () => {
  const src = read(PAGE);
  assert.doesNotMatch(src, /"use client"|useEffect|setInterval|setTimeout|requestAnimationFrame|data-reveal/);
  assert.doesNotMatch(src, /media-carousel|media-player|video-player|pausable-loop|flock|taped-photo|Mascot/i);
  for (const locale of LOCALES)
    assert.doesNotMatch(await home(locale), /<(?:video|audio|canvas|script|iframe|img|details)\b/, locale);
});

test("the home names no product and no address by hand, and never links the documentation that moved", async () => {
  const drawing = read(PAGE).split("/* HOME")[1] + read("lib/home.ts");
  for (const { id, name, urls } of [...PRODUCTS, ...LIBRARIES]) {
    assert.ok(!drawing.includes(`"${id}"`) && !drawing.includes(name), `${name} is typed`);
    assert.ok(!drawing.includes(new URL(urls.site).host), `${urls.site} is typed`);
  }
  for (const locale of LOCALES)
    assert.ok(!linksOf(await home(locale)).some(({ href }) => href.includes("/docs")), `${locale}: no link to /docs`);
});

const HYPE =
  /revolution|game-?chang|best-in-class|world-class|cutting-edge|state-of-the-art|unparalleled|seamless|next-gen|r[eé]volutionn|r[eé]f[eé]rence mondiale|de pointe|in[eé]gal[eé]|sans pr[eé]c[eé]dent|le meilleur|la meilleure|the best/i;

test("the home's tone is restrained: no hype word, no exclamation, no em dash, no AI as the pitch", () => {
  for (const locale of LOCALES) {
    const said = spoken(locale);
    assert.doesNotMatch(said, HYPE, locale);
    assert.doesNotMatch(said, /!|[—–]/, `${locale}: an exclamation or a long dash`);
    assert.doesNotMatch(said, /intelligen|\bIA\b|\bAI\b/, locale);
  }
  for (const sample of ["revolutionary", "game-changing", "best-in-class", "révolutionnaire"])
    assert.match(sample, HYPE);
});

test("the home's meta description does not call the products open source (AGENTS.md: no licence for a product)", () => {
  const descriptions = [...read(PAGE).matchAll(/description:\s*\n?\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(descriptions.length >= 2, "FR and EN descriptions");
  for (const d of descriptions)
    assert.doesNotMatch(d, /open[- ]source (products|software products)|produits open source/i, d);
});

test("nothing of the former homes is left: no FAQ, no section file, no word that no page says", () => {
  for (const name of ["Company", "ContactCta", "KnowHow", "HomeHero", "HeroIntro", "ProductShowcase", "Direction"])
    assert.ok(!existsSync(`app/components/home/${name}.tsx`), `${name} came back`);
  for (const file of ["app/components/ProductFaq.tsx", "app/components/home/home.css", "lib/direction.ts"])
    assert.ok(!existsSync(file), `${file} came back`);
  // /story and the watch pages still read « engine », « stack », « visuals », « showcase » and « films » (krizaka-internal#8104);
  // « direction » waits for krizaka-internal#8103, which moves it.
  const kept = ["engine", "stack", "direction", "visuals", "showcase", "films"];
  for (const locale of LOCALES) {
    const { site } = getDictionary(locale);
    assert.equal(site.faq, undefined, `${locale}: site.faq`);
    assert.deepEqual(Object.keys(site.home).sort(), [...HOME_SECTIONS, "state", ...kept].sort(), locale);
  }
});
