import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FOREIGN_WRITERS,
  LAYOUT_README,
  RETIRED,
  ZONE,
  assertUnder,
  libraryPath,
  misplaced,
  placement,
  targetOf,
} from "../scripts/bunny-layout.mjs";

test("each writer stays under its prefix", () => {
  assert.equal(assertUnder("site", "site/home/a.1234567890.jpg"), "site/home/a.1234567890.jpg");
  assert.throws(() => assertUnder("site", "pr-assets/x/y/z.png"), /outside site\//);
  assert.throws(() => assertUnder("pr-assets", "pr-assets/../site/a.png"), /outside/);
  assert.throws(() => assertUnder("site", "krizaka-assets/site/a.png"), /outside/);
});

test("the audit accepts the layout and flags the rest", () => {
  for (const ok of [
    "README.txt",
    "site/products/yomizaka/tour/alex-bid.3f2a9c1b7e.mp4",
    "site/people/akinaza/hana-512.b0be072833.webp",
    "site/docs/orazaka/mobile/clip-watch-poster.9fc5d19c39.webp",
    "site/brand-films/loops/owl-square-dark.0123456789.mp4",
    "site/brand-films/film/le-monde-de-krizaka-en.0123456789.vtt",
    "maps/v1/tiles/quebec-20261012.pmtiles",
    "maps/v1/fonts/Noto Sans Regular/0-255.pbf",
    "pr-assets/krizaka-com/111-mobile-promo/clip.mp4",
    "brand/akinaza/logo-dark.svg",
    "brand/manifest.json",
    "people/defaults/v1/yomizaka/person-3-256.webp",
    "defaults/v1/person/boom-bap-512.webp",
    "defaults/v1/folder/folder-2.svg",
    "defaults/v1/banner/the-neon-flamingo-1920.webp",
    "defaults/v1/manifest.json",
    "people/personas/ui/ada-512.webp",
    "products/orazaka/tour/tea-pour.mp4",
    "ui/maps/cluster-dark.731f2c4fa2.png",
  ])
    assert.equal(misplaced(ok), null, ok);
  for (const bad of [
    "krizaka-assets/pr-assets/krizaka-com/_probe/probe.txt",
    "site/misc/a.1234567890.png",
    "site/home/a.png",
    "maps/tiles/world.pmtiles",
    "pr-assets/krizaka-com/loose.png",
    "tmp/test.txt",
    "brand/retired/logo-dark.svg",
    "brand/unknown",
    "people/avatars/a.png",
    "defaults/v1/avatar/x-256.webp",
    "defaults/v1/person/Boom.webp",
    "defaults/person/a-256.webp",
    "products/akinaza/misc/a.png",
    "ui/loose.png",
  ])
    assert.ok(misplaced(bad), bad);
});

test("the README names every prefix", () => {
  for (const prefix of Object.keys(ZONE)) assert.match(LAYOUT_README, new RegExp(`^${prefix}/`, "m"));
});

test("the library maps what site/ serves to human names, and RETIRED never claims a live folder", () => {
  assert.equal(libraryPath("home/backdrop/orazaka.mp4"), "products/orazaka/home/backdrop.mp4");
  assert.equal(libraryPath("products/orazaka/tour/a.mp4"), "products/orazaka/tour/a.mp4");
  assert.equal(libraryPath("docs/orazaka/mobile/x.webp"), "products/orazaka/docs/mobile/x.webp");
  assert.equal(libraryPath("people/ui/ada-256.webp"), "people/personas/ui/ada-256.webp");
  assert.equal(libraryPath("home/kit/frames/a.png"), null);
  // krizaka/.github#413: no departed product is named; RETIRED never claims a presented product's folder.
  assert.ok(!RETIRED.some((re) => re.test("site/products/akinaza/tour/a.0123456789.mp4")));
});

test("an unknown site folder of layout v2 is still checked", () => {
  assert.ok(misplaced("sites/nosuch/mobile/x.png"), "an unknown site is still checked");
});

test("the prefixes another writer owns are declared once, in the layout, and prune never lists them", () => {
  // Orazaka's generated clips (gallery-video, video) are written by the Orazaka GPU batch, not by this site's manifest.
  for (const prefix of ["site/products/orazaka/gallery-video/", "site/products/orazaka/video/"]) {
    assert.ok(
      FOREIGN_WRITERS.some((p) => prefix.startsWith(p)),
      `${prefix} is owned by another writer`,
    );
  }
  assert.ok(FOREIGN_WRITERS.includes("site/blog/"));
  // The other product sites name their landing recordings the same way (their lib/tour.ts): never pruned here either.
  for (const product of ["orazaka", "yomizaka", "akinaza"]) {
    const clip = `site/products/${product}/tour/phone-keep.abcdef1234.mp4`;
    assert.ok(
      FOREIGN_WRITERS.some((p) => clip.startsWith(p)),
      `${clip} is owned by dev.${product}.com`,
    );
  }
});

test("Akinaza's first-client journey clips are a legitimate kind of a site's media (storage-zone audit: 37 objects)", () => {
  for (const p of [
    "site/products/akinaza/first-client/phone-akinaza-books-en.8206ffd160.mp4",
    "site/products/akinaza/first-client/desktop-akinaza-books-fr-captions.f7b918ee3b.vtt",
  ]) {
    assert.equal(misplaced(p), null, p);
    assert.equal(placement(p).state, "legacy", p);
  }
  assert.equal(misplaced("sites/akinaza/first-client/phone-akinaza-books-en.8206ffd160.mp4"), null);
  assert.ok(misplaced("sites/akinaza/nosuch-kind/a.8206ffd160.mp4"), "other kinds are still checked");
});

test("render candidates under site/renders/<run>/ are transient, not misplaced (krizaka-internal#1953)", async () => {
  const { misplaced } = await import("../scripts/bunny-layout.mjs");
  assert.equal(misplaced("site/renders/2026-10-30-blog-v2/r01.png"), null);
  assert.notEqual(misplaced("site/renders/r01.png"), null);
});

test("Kridoc (the managed storage) has its brand folder, and is not retired (krizaka-internal#2033)", () => {
  assert.equal(misplaced("brand/kridoc/mark-dark.svg"), null);
  assert.equal(misplaced("org/v1/brand/kridoc/mark-dark.svg"), null);
  assert.ok(!RETIRED.some((re) => re.test("brand/kridoc/mark-dark.svg")));
});

test("Kridoc's site has its folder in the layout", () => {
  assert.equal(misplaced("sites/kridoc/home/a.0123456789.png"), null);
  assert.equal(targetOf("site/products/kridoc/home/a.0123456789.mp4"), "sites/kridoc/home/a.0123456789.mp4");
});

test("Kridoc has no application folder", () => {
  assert.match(misplaced("apps/kridoc/uploads/a.0123456789.png"), /^not apps\//);
});

test("the Krizaka Agents mark has its brand folder (krizaka-internal#7459)", () => {
  for (const path of ["brand/agents/favicon.svg", "org/v1/brand/agents/logo-dark-64.png"]) {
    assert.equal(misplaced(path), null, path);
  }
  assert.equal(targetOf("brand/agents/favicon.svg"), "org/v1/brand/agents/favicon.svg");
  assert.notEqual(misplaced("sites/agents/home/a.0123456789.png"), null, "a brand folder only, no site");
});

test("the marks keep their code-name folders until krizaka-ui re-exports them under the commercial names (krizaka-internal#2659)", () => {
  for (const brand of ["sovkora", "verikora", "folioviv", "orazaka", "yomizaka", "akinaza", "kachizaka"]) {
    assert.equal(misplaced(`org/v1/brand/${brand}/mark-dark.svg`), null, brand);
  }
});
