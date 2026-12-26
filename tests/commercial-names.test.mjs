import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CODE_NAMES, brandOf, catalogueValues, findCodeNames } from "@krizaka/org";
import { PRODUCT_IDS, siteUrlOf } from "../lib/product-hosts.ts";
import { renderAt, textOf } from "./helpers/render.mjs";

const { PRODUCTS } = await import("@/lib/family");

// Commercial names (Oussama, 2026-11-01, krizaka-internal#2103): the site shows Verikora, Folioviv and Sovkora; the code names
// (verikora, folioviv, sovkora) stay in ids, addresses and repositories, never in a rendered word.
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the home's product cards carry the commercial names, read from @krizaka/org", () => {
  const byId = Object.fromEntries(PRODUCTS.map((p) => [p.id, p.name]));
  assert.deepEqual(byId, {
    sovkora: "Sovkora",
    verikora: "Verikora",
    folioviv: "Folioviv",
    kridoc: "Kridoc",
    agents: "Krizaka Agents",
  });
  assert.doesNotMatch(read("lib/family.ts"), /name: "/, "the name is data, never typed");
});

test("the public addresses are the commercial www domains (founder, 2026-11-04): no code-name host is linked", () => {
  assert.deepEqual(Object.fromEntries(PRODUCTS.map((p) => [p.id, p.urls.site])), {
    sovkora: "https://www.sovkora.com",
    verikora: "https://www.verikora.com",
    folioviv: "https://www.folioviv.com",
    kridoc: "https://www.kridoc.com",
    agents: "https://agents.krizaka.com",
  });
  for (const id of PRODUCT_IDS) assert.equal(siteUrlOf(id), new URL(brandOf(id).domains.site).origin, id);
});

test("no code name in a message or in the llms files", () => {
  const files = ["messages/en.json", "messages/fr.json", "lib/llms-sections.ts"];
  for (const f of files) {
    const pieces = f.endsWith(".json") ? catalogueValues(JSON.parse(read(f))) : [["", read(f)]];
    for (const [key, text] of pieces) assert.deepEqual(findCodeNames(text), [], `${f} ${key}`);
  }
});

test("the home names Sovkora, Verikora and Folioviv in both languages, and no retired name", async () => {
  for (const locale of ["en", "fr"]) {
    const html = await renderAt("app/[locale]/page.tsx", `/${locale}`, { params: Promise.resolve({ locale }) });
    const text = textOf(html);
    for (const n of ["Sovkora", "Verikora", "Folioviv"]) assert.ok(text.includes(n), `${locale}: ${n}`);
    for (const code of Object.keys(CODE_NAMES)) assert.ok(!text.toLowerCase().includes(code), `${locale}: ${code}`);
  }
});

test("a release line says the commercial names, in prose and hosts; repositories and packages keep their address", async () => {
  const { commercialWords } = await import("../lib/commercial-words.ts");
  const [code] = Object.keys(CODE_NAMES); // the retired ids are read from the org package, the only place they are written
  const name = CODE_NAMES[code];
  const cap = (w) => w[0].toUpperCase() + w.slice(1);
  assert.equal(commercialWords(`${cap(code)} reads it`), `${cap(name)} reads it`);
  assert.equal(commercialWords(`${code} and ${cap(code)}`), `${name} and ${cap(name)}`);
  assert.equal(commercialWords(`moves to www.${code}.com`), `moves to www.${name}.com`);
  assert.equal(commercialWords(`dev.${code}.com`), `dev.${name}.com`);
  for (const kept of [`${code}-edge`, `@krizaka/${code}-cli`, `@krizaka/${code}`]) {
    assert.equal(commercialWords(kept), kept);
  }
});

/* krizaka-internal#2836: a merge-group build timed out on 15 changelog sources, the list filled with older @krizaka/ui lines
   citing `krizaka/<old-name>#478`, and the code-names check refused 48 of them. The org's repositories were renamed (GitHub
   redirects the old path): a reference to one says its current name, so the page never depends on which sources answered. */
test("a reference to a renamed repository of the org says its current name, for every retired id", async () => {
  const { commercialWords } = await import("../lib/commercial-words.ts");
  const { codeNameProblems } = await import("../scripts/check-code-names.mjs");
  for (const [code, id] of Object.entries(CODE_NAMES)) {
    assert.equal(commercialWords(`fills its frame (krizaka/${code}#488).`), `fills its frame (krizaka/${id}#488).`);
    assert.equal(
      commercialWords(`https://github.com/krizaka/${code}/pull/12`),
      `https://github.com/krizaka/${id}/pull/12`,
    );
    const line = commercialWords(
      `feat(shop): ${code} closing call (krizaka/${code}#478 slice 1), see github.com/krizaka/${code}.`,
    );
    assert.deepEqual(codeNameProblems(line), [], line);
  }
});

test("the footer's family names are the commercial names, the rest of the family unchanged", async () => {
  const { org } = await import("@krizaka/org");
  const names = Object.fromEntries(org.family.map((e) => [e.id, e.name]));
  assert.equal(names.sovkora, "Sovkora");
  assert.equal(names.verikora, "Verikora");
  assert.equal(names.folioviv, "Folioviv");
  assert.equal(names.krizaka, "Krizaka");
});
