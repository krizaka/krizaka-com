import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./helpers/render.mjs";

const { PRODUCTS } = await import("@/lib/family");

// Réunion 6 (2026-11-05), wave 1 (krizaka-internal#2629): one status per product, the same word everywhere; « the owl knows every face »
// cannot be read as biometrics; no page claims « Loi 25, par construction » while the EFVP is not published.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const m = { fr: JSON.parse(read("messages/fr.json")), en: JSON.parse(read("messages/en.json")) };

test("one status word per product: In development (all five)", () => {
  assert.equal(PRODUCTS.length, 5);
  assert.ok(PRODUCTS.every((p) => p.status === "development"));
  const labels = (l) => m[l].site.nav.status;
  assert.equal(labels("fr").development, "En développement");
  assert.equal(labels("fr").paused, "En pause");
  assert.equal(labels("fr").design, "En conception");
  assert.equal(labels("en").development, "In development");
  assert.equal(labels("en").paused, "Paused");
  assert.equal(labels("en").design, "In design");
});

test("the owl reads and quotes: nothing says it knows or recognises faces (it reads as biometrics)", () => {
  const faces = /chaque visage|tous les visages|every face|recogni[sz]e[sd]? (faces|visages)|reconna[iî]t/i;
  for (const l of ["fr", "en"]) assert.doesNotMatch(JSON.stringify(m[l]), faces, l);
});

test("no page claims « Loi 25, par construction » until the EFVP is published", () => {
  const claim = /Loi 25,? par construction|Law 25,? by (construction|design)/i;
  for (const l of ["fr", "en"]) assert.doesNotMatch(JSON.stringify(m[l]), claim, l);
});
