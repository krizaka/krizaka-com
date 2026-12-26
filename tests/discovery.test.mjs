import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { linksOf, renderAt } from "./helpers/render.mjs";
import { unreadMessages } from "./helpers/message-readers.mjs";

const { PRODUCTS } = await import("@/lib/family");
const { getDictionary } = await import("@/lib/i18n");
const { SITE_PAGES } = await import("@/lib/og-pages");
const { SITE_URL } = await import("@/lib/site");

// What a search engine, an assistant and a shared link say of the site is what its pages say (krizaka-internal#8109).
const LOCALES = ["fr", "en"];
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const filesOf = (folder) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(tsx?|json)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name));
const pageOf = (path) => `app/[locale]${path}/page.tsx`;
const props = (locale) => ({ params: Promise.resolve({ locale }) });

/** The `meta` of the boards (site-v2, 2026-12-24), typeset as the site typesets every word. The English terms take the name of their
    page, « Terms of Service », where the board said « Terms of use ». */
const BOARDS = {
  fr: {
    "": "Krizaka : des logiciels pour les entreprises d’ici",
    "/contact": "Contact : écrire à l’équipe de Krizaka",
    "/services": "Krizaka Entreprise : modules sur mesure et maintenance",
    "/about": "À propos de Krizaka",
    "/terms": "Conditions d’utilisation de krizaka.com",
  },
  en: {
    "": "Krizaka: software for local businesses",
    "/contact": "Contact: write to the Krizaka team",
    "/services": "Krizaka Entreprise: custom modules and maintenance",
    "/about": "About Krizaka",
    "/terms": "Terms of Service of krizaka.com",
  },
};
const plain = (text) => text.replaceAll(/[\u00a0\u202f]/g, " ");
/** The title a browser shows: a page's own, or its words in the layout's `… | Krizaka`. */
const shownTitle = (title) => plain(typeof title === "string" ? `${title} | Krizaka` : title.absolute);

test("each drawn page has the title of its board", async () => {
  for (const locale of LOCALES) {
    for (const { path } of SITE_PAGES) {
      const { generateMetadata } = await import(`@/${pageOf(path)}`);
      const { title, description, openGraph } = await generateMetadata(props(locale));
      const board = BOARDS[locale][path];
      if (board) assert.equal(shownTitle(title), board, `${locale}${path}`);
      assert.doesNotMatch(shownTitle(title), /Krizaka \| Krizaka$/, `${locale}${path}: the brand once`);
      for (const words of [shownTitle(title), openGraph.title]) assert.doesNotMatch(words, /open[- ]source/i, words);
      assert.ok(description.length > 0, `${locale}${path}: a description`);
    }
    const layout = await (await import("@/app/[locale]/layout")).generateMetadata(props(locale));
    assert.equal(plain(layout.title.default), BOARDS[locale][""], `${locale}: the default is the home's`);
    assert.equal(layout.keywords, undefined, "no search engine reads a list of keywords");
    assert.equal(
      plain(getDictionary(locale).site.notFound.metaTitle),
      { fr: "Page introuvable", en: "Page not found" }[locale],
    );
  }
});

test("the description of a drawn page is its lead", async () => {
  for (const locale of LOCALES) {
    const { home, about, services, contactPage } = getDictionary(locale).site;
    for (const [path, lead] of [
      ["", home.hero.lead],
      ["/about", about.lead],
      ["/services", services.lead],
      ["/contact", contactPage.lead],
    ]) {
      const { generateMetadata } = await import(`@/${pageOf(path)}`);
      assert.equal((await generateMetadata(props(locale))).description, lead, `${locale}${path}`);
    }
  }
});

test("the sitemap lists the seven pages in both languages", async () => {
  const { default: sitemap } = await import("@/app/sitemap");
  const pages = ["", "/about", "/services", "/changelog", "/contact", "/privacy", "/terms"];
  assert.deepEqual(
    sitemap().map(({ url }) => url),
    pages.flatMap((path) => LOCALES.map((locale) => `${SITE_URL}/${locale}${path}`)),
  );
});

/** Data a build writes and git ignores: the releases as GitHub gives them (tests/changelog.test.mjs holds what is shown), and the
    products' checklists, which no page reads. */
const GENERATED = ["lib/changelog.json", "lib/dev-preview-checklists.json"];

test("no page links the code of a product", async () => {
  const repositories = PRODUCTS.flatMap(({ id, urls }) => [`github.com/krizaka/${id}`, urls.repo ?? []].flat());
  // `krizaka/sovkora` is not named by `krizaka/sovkora-media`: what follows the address must end its last word.
  const names = (text, repo) =>
    text
      .split(repo)
      .slice(1)
      .some((rest) => !/^[\w-]/.test(rest));
  const linksCode = (text) => repositories.filter((repo) => names(text, repo));
  for (const folder of ["app", "lib", "messages"])
    for (const file of filesOf(folder)) {
      if (GENERATED.includes(file)) continue;
      assert.deepEqual(linksCode(read(file)), [], file);
    }
  for (const locale of LOCALES)
    for (const { path } of SITE_PAGES) {
      const html = await renderAt(pageOf(path), `/${locale}${path}`, props(locale));
      assert.deepEqual(
        linksCode(
          linksOf(html)
            .map(({ href }) => href)
            .join("\n"),
        ),
        [],
        `${locale}${path}`,
      );
    }
});

test("every message key has a reader", () => {
  const { total, unread } = unreadMessages();
  assert.ok(total > 0);
  assert.deepEqual(unread, []);
});
