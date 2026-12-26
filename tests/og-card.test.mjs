import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

import "./helpers/render.mjs";
import { read } from "./helpers/source.mjs";

const { SITE_PAGES } = await import("@/lib/og-pages");

/* One share image per page (founder, 2026-11-07, krizaka-internal#2833), in the look of the pages since krizaka-internal#8109: the mark, the
   page's own title and its address. The built pages are checked by scripts/check-seo.mjs in the container smoke. */
const routeOf = (path) => `app/[locale]${path}/opengraph-image.tsx`;

test("every page of the site has its own image route, which draws its own card", () => {
  for (const { id, path } of SITE_PAGES) {
    assert.ok(existsSync(routeOf(path)), `${id}: ${routeOf(path)}`);
    assert.match(read(routeOf(path)), new RegExp(`pageShareImage\\("${id}"\\)`), id);
  }
});

test("the card wears the mark and the two faces, nothing of the notebook", () => {
  const code = read("lib/og-card.tsx").replaceAll(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  assert.match(code, /themes\.light/);
  for (const file of [
    "lib/marks/krizaka-light.svg",
    "node_modules/@krizaka/fonts/files/native/PlusJakartaSans-Bold.ttf",
    "node_modules/@krizaka/fonts/files/native/AtkinsonHyperlegibleNext-Regular.ttf",
  ])
    assert.ok(code.includes(`"${file}"`), file);
  assert.doesNotMatch(code, /§|paperRule|YoungSerif|CourierPrime/, "no ruling, margin, section sign or notebook face");
  assert.doesNotMatch(
    code,
    /#[0-9a-f]{3,8}\b|rgba?\(|gradient|blur|boxShadow|borderRadius/i,
    "no typed colour, no effect",
  );
});

// The library's file, copied unchanged until @krizaka/ui ships its marks as files (krizaka-internal#8093).
test("the mark of the card is the official drawing", () => {
  const digest = createHash("sha256").update(read("lib/marks/krizaka-light.svg")).digest("hex");
  assert.equal(digest, "ae5cc82a6053c9dc1dac1689163369c4807aedc72e96348f4a38dd1da0be9362");
});

test("a card is a png of the size a shared link expects", async () => {
  const { OG_SIZE, shareImage } = await import("@/lib/og-card");
  const image = await shareImage({ title: "Des logiciels pour les entreprises d’ici.", address: "www.krizaka.com/fr" });
  const png = Buffer.from(await image.arrayBuffer());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [OG_SIZE.width, OG_SIZE.height]);
});

test("every page sets its own share title and an og:url that is its canonical", async () => {
  for (const locale of ["fr", "en"]) {
    const titles = new Set();
    for (const { path } of SITE_PAGES) {
      const { generateMetadata } = await import(`@/app/[locale]${path}/page`);
      const { alternates, openGraph } = await generateMetadata({ params: Promise.resolve({ locale }) });
      assert.equal(openGraph.url, alternates.canonical, path);
      titles.add(openGraph.title);
    }
    assert.equal(titles.size, SITE_PAGES.length, `${locale}: no two pages share a title`);
  }
});
