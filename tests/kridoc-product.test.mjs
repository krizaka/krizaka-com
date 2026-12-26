import { test } from "node:test";
import assert from "node:assert/strict";
import { brandOf } from "@krizaka/org";

import "./helpers/render.mjs";
import { read } from "./helpers/source.mjs";

const { PRODUCTS, sentenceOf } = await import("@/lib/family");

// Kridoc is shown like the other products (founder, 2026-11-14, krizaka-internal#3559). What every product gets is proved on the
// whole list (tests/llms, org-family, home-page); this file holds what is Kridoc's own.
const kridoc = PRODUCTS.find(({ id }) => id === "kridoc");

test("Kridoc is a product in development, on its own commercial site", () => {
  assert.equal(kridoc?.status, "development");
  assert.equal(kridoc.urls.site, new URL(brandOf("kridoc").domains.site).origin);
});

test("Kridoc's words say business documents, never hosting, databases or a price", () => {
  for (const locale of ["en", "fr"]) {
    const line = sentenceOf(kridoc, locale);
    assert.match(line, /documents/, locale);
    assert.doesNotMatch(line, /hosting|hébergement|database|base de donn|\$|€|prix|price|gratuit|free/i, locale);
  }
});

test("left out on purpose: the changelog has no chip, the mobile discovery no entry", () => {
  assert.match(read("lib/product-hosts.ts"), /RELEASE_PRODUCT_IDS = \["sovkora", "verikora", "folioviv"\]/);
  assert.doesNotMatch(read("lib/services.signed.json"), /kridoc/i, "the signed discovery document carries no Kridoc");
});
