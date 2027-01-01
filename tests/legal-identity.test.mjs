import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { org } from "@krizaka/org";
import { renderAt, textOf } from "./helpers/render.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const site = read("lib/site.ts");

test("the company is data: its legal name and its NEQ, as the REQ publishes them", () => {
  assert.match(site, /legalName: "Technologies Krizaka Inc\."/);
  assert.match(site, /neq: "1182652231"/);
});

test("the footer names the company without its NEQ, which both legal pages give, in both languages", async () => {
  const { legalName, neq, city } = org.company;
  assert.match(read("app/components/LegalPage.tsx"), /format\(p, COMPANY\)/);
  for (const l of ["en", "fr"]) {
    const words = textOf(await renderAt("app/components/SiteFooter.tsx", `/${l}`));
    assert.match(words, new RegExp(`${legalName}.*${city}`, "s"), `${l}: the legal line`);
    assert.ok(!words.includes("NEQ") && !words.includes(neq), `${l}: no number in the footer`);
    assert.equal(words.split(legalName).length, 2, `${l}: the company is named once`);
    const s = JSON.parse(read(`messages/${l}.json`)).site;
    for (const page of ["privacy", "terms"])
      assert.match(s.legal[page].sections[0].paragraphs[0], /\{legalName\}.*\{neq\}/, `${l}: ${page}`);
  }
});

test("nothing private reaches the site: no street, postal code, phone or tax account number", () => {
  for (const l of ["en", "fr"]) {
    const text = read(`messages/${l}.json`);
    assert.doesNotMatch(
      text,
      /Sainte-Marguerite|H4C\s?\d|clicS[ÉE]QUR|\bTPS\b.*\d{9}|\bTVQ\b.*\d{10}|\(?514\)?[ -.]?\d{3}[ -.]?\d{4}/,
      l,
    );
  }
  assert.doesNotMatch(site, /Sainte-Marguerite|H4C/);
});

// Founder, 2026-11-01: the company was named twice (« Une entreprise de Technologies Krizaka » and the legal line).
test("the footer names the company once, by its registered name — no signature line beside the legal identity", () => {
  assert.doesNotMatch(read("app/components/SiteFooter.tsx"), /signature|COMPANY/);
  for (const l of ["en", "fr"]) assert.equal(JSON.parse(read(`messages/${l}.json`)).site.footer.signature, undefined);
  assert.match(site, /name: "Technologies Krizaka"/);
});
