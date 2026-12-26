import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LLMS_TEMPLATES, productLines, renderLlmsText, stackLines } from "../lib/llms-sections.ts";
import { summary } from "../lib/npm-catalogue.ts";
import { isOperatedPackage } from "../lib/package-catalogue.ts";
import { PRODUCTS } from "../lib/products.ts";
import retiredIds from "../lib/retired-product-ids.json" with { type: "json" };
import { STACK } from "../lib/stack.ts";

/* llms.txt and llms-full.txt said « ships seven products », Folioviv « in development » once it was paused, and pointed to
   /en/open-source (a 308): their products and their stack were typed by hand (krizaka-internal#2807). They are data now. */
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const about = JSON.parse(read("content/llms-about.json"));
const en = JSON.parse(read("messages/en.json"));
const word = (s) => en.site.nav.status[s].label;
const FILES = Object.keys(LLMS_TEMPLATES);
const template = (f) => LLMS_TEMPLATES[f];

test("every product and every stack part has its line, and no line is left for what the site does not present", () => {
  assert.deepEqual(Object.keys(about.products).sort(), PRODUCTS.map((p) => p.id).sort());
  assert.deepEqual(Object.keys(about.stack).sort(), STACK.map((s) => s.id).sort());
});

test("each product line says the product's live status, its public address and its source", () => {
  const lines = productLines(PRODUCTS, about, word).split("\n");
  assert.equal(lines.length, PRODUCTS.length);
  for (const p of PRODUCTS) {
    const line = lines.find((l) => l.startsWith(`- ${p.name} (`));
    assert.ok(line, p.id);
    assert.ok(line.includes(`(${word(p.status).toLowerCase()})`), `${p.id}: status ${p.status}`);
    assert.ok(
      line.includes(`Site: ${p.siteUrl}`) &&
        (p.repoUrl ? line.includes(`source: ${p.repoUrl}`) : !line.includes("source:")),
      `${p.id}: addresses`,
    );
  }
  assert.deepEqual(
    lines.map((l) => l.slice(2, l.indexOf(" ("))),
    ["Sovkora", "Verikora", "Folioviv", "Kridoc"].filter((n) => PRODUCTS.some((p) => p.name === n)),
    "the home's order",
  );
});

test("a product or a stack part without its line fails the build, it is never left out quietly", () => {
  assert.throws(() => productLines(PRODUCTS, { products: {}, stack: {} }, word), /no line for the product/);
  assert.throws(() => stackLines(STACK, { products: {}, stack: {} }), /no line for the stack part/);
  assert.equal(stackLines(STACK, about).split("\n").length, STACK.length);
});

test("both files take their products and stack from the data, and type no product line of their own", () => {
  for (const f of FILES) {
    const text = template(f);
    assert.match(text, /\{\{PRODUCTS\}\}/, `${f}: the products are data`);
    assert.match(text, /\{\{STACK\}\}/, `${f}: the stack is data`);
    for (const p of PRODUCTS)
      assert.doesNotMatch(text, new RegExp(`^- ${p.name}\\b`, "m"), `${f}: no typed line for ${p.name}`);
  }
});

test("every krizaka.com address in the files is a page the sitemap lists, never a redirect (/en/open-source answered 308)", () => {
  const sitemap = read("app/sitemap.ts");
  const paths = [...sitemap.matchAll(/^\s+"(\/[a-z-]*)",$/gm)].map((m) => m[1]);
  for (const f of FILES)
    for (const [, path] of template(f).matchAll(/\{\{SITE_URL\}\}\/en(\/[a-z-]+)?/g)) {
      if (path) assert.ok(paths.includes(path), `${f}: /en${path} is not a page of the sitemap`);
    }
});

test("the line on the contact form names the kinds the form has, and no other", () => {
  const { business, privacy, other } = en.site.contactForm.topics;
  assert.deepEqual(Object.keys(en.site.contactForm.topics), ["business", "privacy", "other"]);
  const said = `(${business}, ${privacy} or ${other}, per product)`.toLowerCase();
  assert.ok(template("llms-full.txt").includes(`/en/contact ${said}`), said);
});

test("lists every product of the home", () => {
  const input = {
    siteUrl: "https://www.krizaka.com",
    products: PRODUCTS,
    stack: STACK,
    agents: { id: "agents", name: "Krizaka Agents", url: "https://agents.krizaka.com" },
    rust: { id: "rust", name: "Krizaka Rust", url: "https://rust.krizaka.com" },
    about,
    statusWord: word,
    packages: "- @krizaka/ui@1.0.0",
  };
  for (const f of FILES) {
    const text = renderLlmsText(f, input);
    assert.doesNotMatch(text, /coming soon/i, `${f}: nothing promised as soon`);
    assert.doesNotMatch(text, /\{\{/, `${f}: every placeholder is filled`);
    assert.ok(
      text.includes("Krizaka UI, Krizaka Java and Krizaka TypeScript"),
      `${f}: the published parts, from STACK`,
    );
    for (const name of [...PRODUCTS.map((p) => p.name), "Krizaka Agents", "Krizaka Rust", "Krizaka Lab"])
      assert.ok(text.includes(`- ${name}`), `${f}: ${name}`);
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
