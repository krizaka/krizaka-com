import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { org } from "@krizaka/org";
import { PRODUCTS } from "../lib/products.ts";
import { PRODUCT_IDS } from "../lib/product-hosts.ts";
import { familyIds, familyMembers, familyNode } from "../lib/family-nodes.ts";
import en from "../messages/en.json" with { type: "json" };
import fr from "../messages/fr.json" with { type: "json" };

/** The products, then the open-source members. Krizaka Agents is a method, not a product: it has no brand and no status. */
const PRODUCT = org.products.map((p) => p.id);
const OPEN_SOURCE = org.members.filter((m) => m.group === "open-source").map((m) => m.id);

test("structured-data.ts types no id list: its family is read from the org", () => {
  const src = readFileSync(new URL("../lib/structured-data.ts", import.meta.url), "utf8");
  assert.match(src, /const FAMILY = familyMembers\(\)/);
  assert.doesNotMatch(src, /id: "/);
  assert.doesNotMatch(readFileSync(new URL("../lib/products.ts", import.meta.url), "utf8"), /id: "/);
});

test("the JSON-LD family is the org's public products and open-source members, in the org's order", () => {
  assert.deepEqual(familyIds(), [...PRODUCT, ...OPEN_SOURCE]);
});

test("the JSON-LD names the open-source members beside the products, from the org data", () => {
  const graph = familyMembers().map((m) => familyNode(m, "d"));
  const names = graph.map((n) => n.name);
  for (const id of OPEN_SOURCE) {
    const m = org.members.find((x) => x.id === id);
    assert.ok(names.includes(m.name), `${m.name} missing`);
    assert.ok(graph.some((n) => n.url === m.urls.site));
  }
  for (const id of PRODUCT) {
    const m = org.members.find((x) => x.id === id);
    assert.ok(graph.some((n) => n.url === m.urls.site && n["@type"] === "SoftwareApplication"));
  }
});

test("every family member has its description in English and French", () => {
  for (const dict of [en, fr]) {
    for (const id of familyIds()) assert.ok(dict.site.structuredData.family[id], id);
  }
});

test("PRODUCTS and PRODUCT_IDS are the org's products", () => {
  assert.deepEqual(
    PRODUCTS.map((p) => p.id),
    PRODUCT,
  );
  assert.deepEqual([...PRODUCT_IDS], PRODUCT);
  for (const p of PRODUCTS) assert.equal(p.repoUrl, org.members.find((m) => m.id === p.id).urls.repo);
});
