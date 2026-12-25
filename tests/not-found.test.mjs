import assert from "node:assert/strict";
import { test } from "node:test";

import { linksOf, renderAt, setRouteLocale } from "./helpers/render.mjs";

const WORDS = {
  fr: {
    title: "Cette page a pris une autre route.",
    text: "L’adresse a peut-être changé.",
    ways: ["Accueil", "Contact"],
  },
  en: { title: "This page took another road.", text: "The address may have changed.", ways: ["Home", "Contact"] },
};

test("a lost visitor gets the ways back and no bird", async () => {
  for (const [locale, words] of Object.entries(WORDS)) {
    const html = await renderAt("app/[locale]/not-found.tsx", `/${locale}/nowhere`);
    const [, h1] = /<h1[^>]*>(.*?)<\/h1>/s.exec(html);
    assert.match(h1, /<span aria-hidden="true"[^>]*>404<\/span>/, "the code is drawn, never read aloud");
    assert.equal(h1.replace(/<span.*?<\/span>/s, "").replaceAll(/<[^>]+>/g, ""), words.title);
    assert.ok(html.includes(words.text), words.text);
    assert.deepEqual(
      linksOf(html).map(({ href, text }) => [href, text]),
      [
        [`/${locale}`, words.ways[0]],
        [`/${locale}/contact`, words.ways[1]],
      ],
    );
    assert.doesNotMatch(html, /<svg|<img|data-bird/i, "no bird");
  }
});

test("the browser title says the page is not found, in both languages", async () => {
  const { generateMetadata } = await import("@/app/[locale]/not-found.tsx");
  for (const [locale, title] of Object.entries({ fr: "Page introuvable", en: "Page not found" })) {
    setRouteLocale(locale);
    assert.deepEqual(await generateMetadata(), { title });
  }
});
