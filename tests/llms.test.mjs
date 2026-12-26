import assert from "node:assert/strict";
import { test } from "node:test";

import "./helpers/render.mjs";
import retiredIds from "../lib/retired-product-ids.json" with { type: "json" };
import { summary } from "../lib/npm-catalogue.ts";
import { isOperatedPackage } from "../lib/package-catalogue.ts";
import { read } from "./helpers/source.mjs";

const { APPLICATIONS, LIBRARIES, METHOD, sentenceOf } = await import("@/lib/family");
const { default: sitemap } = await import("@/app/sitemap");
const { LLMS_FILES, renderLlms } = await import("@/lib/llms");
const { SITE_URL } = await import("@/lib/site");

/* llms.txt and llms-full.txt say what the pages say, from the same data (krizaka-internal#2807, #8109): a product's sentence, state and
   site, a library's site and source. */
const FILES = LLMS_FILES.map((file) => [file, renderLlms(file)]);
const lineOf = (text, member) => text.split("\n").find((line) => line.startsWith(`- ${member.name}`));

test("each product line says its state and its site, never its source", () => {
  assert.equal(APPLICATIONS.length, 4);
  for (const [file, text] of FILES)
    for (const product of APPLICATIONS) {
      const line = lineOf(text, product);
      assert.ok(line, `${file}: ${product.name}`);
      assert.ok(line.includes(sentenceOf(product, "en")), `${file}: the org's sentence of ${product.name}`);
      assert.match(line, /\(in development\)/, `${file}: ${product.name}`);
      assert.ok(line.includes(`Site: ${product.urls.site}`), `${file}: ${product.name}`);
      assert.doesNotMatch(line, /source|github/i, `${file}: ${product.name}`);
    }
});

test("Krizaka Agents is how the products are built, never one of them", () => {
  for (const [file, text] of FILES) {
    const products = text.slice(text.indexOf("## Products"), text.indexOf("## How the products are built"));
    assert.ok(products.length > 0 && !products.includes(METHOD.name), file);
    assert.equal(lineOf(text, METHOD), `- ${METHOD.name}: ${sentenceOf(METHOD, "en")} Site: ${METHOD.urls.site}`, file);
  }
});

test("each library line says its site and its source, the Lab is not listed", () => {
  for (const [file, text] of FILES) {
    for (const library of LIBRARIES) {
      const line = lineOf(text, library);
      assert.ok(line.includes(`Site: ${library.urls.site} · Source: ${library.urls.repo}`), `${file}: ${library.name}`);
    }
    assert.doesNotMatch(text, /Krizaka Lab|lab\.krizaka/, file);
  }
});

test("every krizaka.com address in the files is a page the sitemap lists, never a redirect (/en/open-source answered 308)", () => {
  const listed = sitemap().map(({ url }) => url);
  for (const [file, text] of FILES) {
    const pages = [...text.matchAll(/https:\/\/www\.krizaka\.com\/(?:en|fr)[a-z/-]*/g)].map(([url]) => url);
    assert.deepEqual(new Set(pages), new Set(listed.filter((url) => url.startsWith(`${SITE_URL}/en`))), file);
  }
});

test("the files claim no open product, and say of Krizaka Java what the org says", () => {
  const java = LIBRARIES.find(({ id }) => id === "java");
  for (const [file, text] of FILES) {
    assert.doesNotMatch(text, /in the open|code is public|Maven Central|coming soon/i, file);
    assert.equal(
      lineOf(text, java),
      `- Krizaka Java: ${sentenceOf(java, "en")} Site: ${java.urls.site} · Source: ${java.urls.repo}`,
      file,
    );
    assert.match(text, /Sign-up is closed\./, `${file}: nobody can sign up`);
  }
});

test("a description is summarised to its first clause, in whole words", () => {
  assert.equal(
    summary("The Krizaka front-end platform's components: the primitives (button, card)"),
    "The Krizaka front-end platform's components",
  );
  assert.equal(summary("Mobile push without an SDK: the Expo Push Service relays"), "Mobile push without an SDK");
  assert.equal(summary("Sovkora shared contracts: TypeScript types."), "Sovkora shared contracts");
  assert.equal(summary("v1.2 of the thing"), "v1.2 of the thing");
});

// A package published before the renames still names its repository by the retired id: the same product.
test("llms.txt lists the open-source packages: an operated product's own packages are left out", () => {
  const [retired] = Object.keys(retiredIds);
  const meta = {
    "@krizaka/ui": { repository: "https://github.com/krizaka/krizaka-ui" },
    "@krizaka/product-kit": { repository: "https://github.com/krizaka/sovkora-ui-kit" },
    "@krizaka/old-product-kit": { repository: `https://github.com/krizaka/${retired}-ui-kit` },
    "@krizaka/no-repository": {},
  };
  assert.deepEqual(
    Object.keys(meta).filter((name) => isOperatedPackage(meta, name, ["sovkora"])),
    ["@krizaka/product-kit", "@krizaka/old-product-kit"],
  );
  assert.match(read("lib/llms.ts"), /!isOperatedPackage\(data\.npmMeta, name, PRODUCT_IDS\)/);
});
