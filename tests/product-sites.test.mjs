import { test } from "node:test";
import assert from "node:assert/strict";
import { findCodeNames } from "@krizaka/org";
import { existsSync, readFileSync } from "node:fs";
import { siteHostOf, siteUrlOf, PRODUCT_IDS } from "../lib/product-hosts.ts";
import { cssDecls, strings } from "./helpers/source.mjs";
import { PRODUCTS } from "../lib/products.ts";

// Founder, 2026-11-04 (krizaka-internal#2373): the products' public addresses are their commercial www domains, which show a
// « coming soon » page until each product opens there. A coming-soon page runs no app: the card reads no version from it.
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("lib/retired-product-ids.json equals the org package's historic table, for the presented products", async () => {
  const { retiredProductIds } = await import("../scripts/gen-product-sites.mjs");
  assert.deepEqual(JSON.parse(read("lib/retired-product-ids.json")), retiredProductIds());
  assert.deepEqual(Object.values(retiredProductIds()).sort(), ["folioviv", "kridoc", "sovkora", "verikora"]);
});

test("lib/product-sites.json equals @krizaka/org (run scripts/gen-product-sites.mjs when the package changes)", async () => {
  const { productSites } = await import("../scripts/gen-product-sites.mjs");
  assert.deepEqual(JSON.parse(read("lib/product-sites.json")), productSites());
  assert.doesNotMatch(
    read("lib/product-hosts.ts"),
    /from "@krizaka\/org"/,
    "next.config.ts loads it: no ESM-only import",
  );
});

test("each product's public address is its commercial www domain, from @krizaka/org", () => {
  assert.deepEqual(
    PRODUCT_IDS.map((id) => [id, siteUrlOf(id), siteHostOf(id)]),
    [
      ["sovkora", "https://www.sovkora.com", "www.sovkora.com"],
      ["verikora", "https://www.verikora.com", "www.verikora.com"],
      ["folioviv", "https://www.folioviv.com", "www.folioviv.com"],
      ["kridoc", "https://www.kridoc.com", "www.kridoc.com"],
    ],
  );
});

test("the home reads no version from a product's host (no healthz at build): the generator is gone", () => {
  assert.doesNotMatch(read("app/[locale]/page.tsx"), /devVersion/);
  for (const gone of ["lib/dev-versions.ts", "scripts/gen-dev-versions.mjs", "scripts/dev-versions-lib.mjs"])
    assert.ok(!existsSync(new URL(`../${gone}`, import.meta.url)), gone);
  const scripts = JSON.parse(read("package.json")).scripts;
  for (const s of ["dev", "build"]) assert.doesNotMatch(scripts[s], /gen-dev-versions/);
});

test("no page, message or llms file links a development host (dev.<name>.com) or a retired code-name host of a product", () => {
  const files = ["messages/en.json", "messages/fr.json", "lib/llms-sections.ts", "lib/products.ts"];
  for (const f of files) {
    assert.doesNotMatch(read(f), /dev\.(?:sovkora|verikora|folioviv)\.com/, f);
    assert.deepEqual(findCodeNames(read(f)), [], f);
  }
});
