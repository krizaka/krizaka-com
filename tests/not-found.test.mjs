import assert from "node:assert/strict";
import { test } from "node:test";

import { linksOf, renderAt, setRouteLocale, textOf } from "./helpers/render.mjs";

const WORDS = {
  fr: {
    title: "Cette page a pris une autre route.",
    text: "L’adresse a peut-être changé.",
    ways: ["Accueil", "À propos", "Contact"],
  },
  en: {
    title: "This page took another road.",
    text: "The address may have changed.",
    ways: ["Home", "About", "Contact"],
  },
};

test("a lost visitor gets the ways back and no bird", async () => {
  for (const [locale, words] of Object.entries(WORDS)) {
    const html = await renderAt("app/[locale]/not-found.tsx", `/${locale}/nowhere`);
    const [, h1] = /<h1[^>]*>(.*?)<\/h1>/s.exec(html);
    assert.match(h1, /<span aria-hidden="true"[^>]*>404<\/span>/, "the code is drawn, never read aloud");
    assert.equal(textOf(h1), `404${words.title}`);
    assert.ok(html.includes(words.text), words.text);
    assert.deepEqual(
      linksOf(html).map(({ href, text }) => [href, text]),
      [
        [`/${locale}`, words.ways[0]],
        [`/${locale}/about`, words.ways[1]],
        [`/${locale}/contact`, words.ways[2]],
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

// The server's title came from the 404, then the browser put back the site's: a page that only throws when it is drawn has
// metadata that resolve to the layout's. They must be « not found » too.
test("the title stays the 404's in the browser: an address that matches nothing has no metadata of its own", async () => {
  const addresses = {
    "app/[locale]/[...missing]/page.tsx": { missing: ["nowhere"] },
    "app/[locale]/films/[id]/page.tsx": { id: "nowhere" },
    "app/[locale]/open-source/[block]/page.tsx": { block: "nowhere" },
  };
  for (const [file, params] of Object.entries(addresses)) {
    const { generateMetadata } = await import(`@/${file}`);
    await assert.rejects(
      async () => generateMetadata({ params: Promise.resolve({ locale: "fr", ...params }) }),
      { digest: "NEXT_HTTP_ERROR_FALLBACK;404" },
      file,
    );
  }
});
