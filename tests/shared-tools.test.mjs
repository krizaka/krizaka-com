/* The code fixer comes from @krizaka/config: until 2027-01 a copy in scripts/ imported a file that was gone and could not start. */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));

test("the code fixer is the bin of the installed @krizaka/config, with no copy here", () => {
  const name = read("package.json").scripts["sg:fix"];
  assert.ok(name in read("node_modules/@krizaka/config/package.json").bin, name);
  assert.equal(existsSync(new URL("../scripts/sg-fix.mjs", import.meta.url)), false);
});
