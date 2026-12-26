import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { CODE_NAMES } from "@krizaka/org";
import { meets } from "./helpers/redirects.mjs";
import { PRODUCT_SITES, RETIRED_PRODUCT_IDS, lastResortRedirects, productRedirects } from "../lib/product-redirects.ts";

// The products live on their own sites (their commercial www domains): every old address of a product page, demo or documentation
// answers 308 with the product's site. The sources are matched with the same path-to-regexp (6.x) Next.js compiles them with.
const require = createRequire(import.meta.url);
const { match } = require("path-to-regexp");
const rules = productRedirects().map((rule) => ({
  ...rule,
  matches: match(rule.source, { decode: decodeURIComponent }),
}));
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Where an old address goes: the first rule that matches it. */
const go = (path) => rules.find((rule) => rule.matches(path));

test("the products' sites: the four presented products, each at its commercial www domain (founder, 2026-11-04)", () => {
  assert.deepEqual(PRODUCT_SITES, {
    sovkora: "https://www.sovkora.com",
    verikora: "https://www.verikora.com",
    folioviv: "https://www.folioviv.com",
    kridoc: "https://www.kridoc.com",
  });
});

// The retired ids are read from the org package (the only place they are written): an incoming link is accepted, never produced.
const OLD = Object.fromEntries(Object.entries(CODE_NAMES).map(([old, id]) => [id, old]));

test("the retired ids come from @krizaka/org and map to the presented products", () => {
  assert.deepEqual(RETIRED_PRODUCT_IDS.map(([, id]) => id).sort(), ["folioviv", "kridoc", "sovkora", "verikora"]);
});

test("Verikora's old documentation lands on its site, in the language of the address (the coming-soon face has no /docs)", () => {
  for (const [path, destination] of [
    [`/fr/docs/${OLD.verikora}/getting-started`, "https://www.verikora.com/:locale/"],
    [`/en/docs/${OLD.verikora}`, "https://www.verikora.com/:locale/"],
    [`/docs/${OLD.verikora}`, "https://www.verikora.com/"],
    [`/docs/${OLD.verikora}/api`, "https://www.verikora.com/"],
  ]) {
    const rule = go(path);
    assert.equal(rule?.destination, destination, path);
    assert.equal(rule?.statusCode, 308, path);
  }
});

test("every /products/<product> address — with or without the locale, any depth — goes to the product's site, 308", () => {
  const ids = [...Object.entries(PRODUCT_SITES), ...RETIRED_PRODUCT_IDS.map(([old, id]) => [old, PRODUCT_SITES[id]])];
  for (const [id, site] of ids) {
    for (const path of [
      `/products/${id}`,
      `/en/products/${id}`,
      `/fr/products/${id}`,
      `/en/products/${id}/demos`,
      `/fr/products/${id}/usecases/some-case`,
      `/products/${id}/docs`,
    ]) {
      const rule = go(path);
      assert.ok(rule, path);
      assert.equal(rule.destination, site, path);
      assert.equal(rule.statusCode, 308, path);
    }
  }
});

test("the old address of a product that left (krizaka/.github#413) answers 308 with the home's products section, never a 404", () => {
  for (const id of ["former", "gone"]) {
    for (const path of [`/products/${id}`, `/en/products/${id}`, `/fr/products/${id}/demos`]) {
      const rule = go(path);
      assert.ok(rule, path);
      assert.match(rule.destination, /^\/(fr|en|:locale)#products$/, path);
      assert.equal(rule.statusCode, 308, path);
    }
  }
});

test("the products' documentation goes to the product's site", () => {
  for (const [path, destination] of [
    [`/docs/${OLD.sovkora}`, "https://www.sovkora.com"],
    [`/en/docs/${OLD.sovkora}/cli`, "https://www.sovkora.com"],
    [`/fr/docs/${OLD.sovkora}/ui/button`, "https://www.sovkora.com"],
    ["/docs/sovkora", "https://www.sovkora.com"],
    [`/docs/${OLD.verikora}`, "https://www.verikora.com/"],
    ["/docs/verikora", "https://www.verikora.com/"],
  ]) {
    const rule = go(path);
    assert.ok(rule, path);
    assert.equal(rule.destination, destination, path);
    assert.equal(rule.statusCode, 308, path);
  }
});

test("the old Sovkora addresses that redirected to its product page go to its site", () => {
  for (const path of [
    `/${OLD.sovkora}`,
    "/en/architecture",
    "/demos",
    "/fr/editions",
    "/get-started",
    "/ingenierie-cognitive",
    "/en/packages",
    "/roadmap",
    "/solutions",
    "/en/use-cases",
    "/fr/use-cases/some-case",
  ]) {
    assert.equal(go(path)?.destination, "https://www.sovkora.com", path);
  }
});

test("/products merged into the home (two views, 2026-10-17): it answers 308 with the home's products section, same language", () => {
  for (const [path, destination, locale] of [
    ["/products", "/en#products"],
    ["/en/products", "/:locale#products", "en"],
    ["/fr/products", "/:locale#products", "fr"],
  ]) {
    const rule = go(path);
    assert.equal(rule?.statusCode, 308, path);
    assert.equal(rule.destination, destination, path);
    assert.equal(rule.matches(path).params.locale, locale, path);
  }
});

test("what stays on krizaka.com is never redirected", () => {
  for (const path of [
    "/",
    "/en",
    "/about",
    "/en/open-source/ui",
    "/contact",
    "/privacy",
    "/terms",
    "/en/docs/ui",
    "/en/docs/ui/button",
  ]) {
    assert.equal(go(path), undefined, path);
  }
});

test("next.config.ts serves these redirects, and no product page, product docs set or kit is left", () => {
  assert.match(read("next.config.ts"), /\.\.\.productRedirects\(\)/);
  assert.ok(!existsSync(new URL("../app/[locale]/products", import.meta.url)), "the products page came back");
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.dependencies["@krizaka/orazaka-design-system"], undefined);
});

test("an old documentation address no rule claims goes to the products section, after every other rule (krizaka/.github#413)", () => {
  const last = lastResortRedirects().map((rule) => ({
    ...rule,
    matches: match(rule.source, { decode: decodeURIComponent }),
  }));
  for (const path of [
    "/docs/some-product",
    "/docs/some-product/getting-started",
    "/fr/docs/some-product/api",
    "/en/docs/a/b/c",
  ]) {
    const rule = last.find((r) => r.matches(path));
    assert.match(rule?.destination, /^\/(fr|en|:locale)#products$/, path);
    assert.equal(rule?.statusCode, 308, path);
  }
  // The hub's share image left with the hub (krizaka-internal#8108): an old address like the others.
  for (const path of ["/en/docs/opengraph-image", "/fr/docs/opengraph-image"])
    assert.equal(last.find((r) => r.matches(path))?.destination, "/:locale#products", path);
  for (const path of ["/docs", "/en/docs", "/fr/docs"])
    assert.equal(
      last.find((r) => r.matches(path)),
      undefined,
      path,
    );
  const config = read("next.config.ts");
  const at = (name) => config.indexOf(`...${name}()`);
  assert.ok(
    at("lastResortRedirects") > at("uiRedirects") &&
      at("uiRedirects") > at("javaRedirects") &&
      at("javaRedirects") > at("productRedirects"),
    "the last resort is served after the product, Java and UI rules",
  );
});

test("one hop, never a chain: a same-site destination always carries its locale (the locale proxy would add a second redirect)", () => {
  for (const rule of [...productRedirects(), ...lastResortRedirects()]) {
    if (rule.destination.startsWith("http")) {
      continue;
    }
    assert.match(rule.destination, /^\/(fr|en|:locale)(#|\/|$)/, `${rule.source} → ${rule.destination}`);
  }
});

test("a locale-less /products answers in the visitor's language: English only for a browser that asks English and never French", () => {
  const [english, french] = productRedirects().filter((r) => r.source === "/products");
  assert.equal(french.destination, "/fr#products");
  assert.equal(french.has, undefined);
  assert.equal(english.destination, "/en#products");
  const [condition] = english.has;
  for (const header of ["en", "en-US,en;q=0.9", "de-DE,de;q=0.9,en;q=0.8"]) assert.ok(meets(condition, header), header);
  for (const header of ["fr-CA,fr;q=0.9,en;q=0.8", "en-CA,en;q=0.9,fr;q=0.8", "de", ""])
    assert.ok(!meets(condition, header), header);
});

test("the old /blog addresses go to blog.krizaka.com (not a 404 under /fr/blog), French under /fr", () => {
  for (const [path, destination] of [
    ["/blog", "https://blog.krizaka.com/"],
    ["/en/blog", "https://blog.krizaka.com/"],
    ["/fr/blog", "https://blog.krizaka.com/fr/"],
    ["/blog/posts/x", "https://blog.krizaka.com/:path+/"],
    ["/fr/blog/posts/x", "https://blog.krizaka.com/fr/:path+/"],
  ]) {
    const rule = go(path);
    assert.equal(rule?.destination, destination, path);
    assert.equal(rule.statusCode, 308, path);
  }
});
