import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { org } from "@krizaka/org";
import "./helpers/render.mjs";

const { PRODUCTS } = await import("@/lib/family");

const root = new URL("../", import.meta.url).pathname;
const messages = (l) => JSON.parse(readFileSync(`${root}messages/${l}.json`, "utf8"));

test("the home never denies the visit counter the privacy page describes", () => {
  for (const l of ["fr", "en"]) {
    const m = messages(l).site;
    assert.doesNotMatch(
      JSON.stringify(m.home),
      /ni mesure d'audience|no analytics|aucune mesure d'audience/i,
      `${l}: the home denies the visit counter`,
    );
  }
});

test("Kridoc has one stage: read from @krizaka/org, never typed in the « later » list", () => {
  assert.equal(PRODUCTS.find((p) => p.id === "kridoc").status, org.products.find((p) => p.id === "kridoc").status);
  for (const l of ["fr", "en"]) {
    const later = JSON.stringify(messages(l).site.about.next);
    assert.doesNotMatch(later, /kridoc/i, `${l}: Kridoc's stage is the org's, not a typed second one`);
  }
});
