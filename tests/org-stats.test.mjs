import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { org } from "@krizaka/org";

const ROOT = new URL("../", import.meta.url).pathname;
const SOURCES = ["lib", "app", "scripts"];
const filesOf = (dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(ts|tsx|mjs)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));

// Without the GitHub snapshot the site lists the organisation's repositories only: no fallback reads a generated product list.
test("the fallback lists no product repository", () => {
  assert.equal(existsSync(join(ROOT, "lib/org-stats.ts")), false, "no org-stats fallback");
  for (const file of SOURCES.flatMap(filesOf)) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /architecture\.json/, `${file} reads product architecture data`);
  }
  const products = org.members.filter((m) => m.kind === "product");
  assert.ok(products.length > 0);
  const drift = readFileSync(join(ROOT, "scripts/check-drift.mjs"), "utf8");
  assert.match(drift, /m\.kind !== "product"/, "the drift check lists no product repository");
});
