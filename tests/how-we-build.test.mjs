import { test } from "node:test";
import assert from "node:assert/strict";
import { family } from "@krizaka/org";

import { howWeBuild } from "../lib/how-we-build.ts";
import { read } from "./helpers/source.mjs";

// Krizaka Agents in llms.txt (lib/llms.ts): its name and its address are the org's.
test("the Krizaka Agents site is the org's address, never one typed here", () => {
  const agents = family.find((m) => m.id === "agents");
  assert.equal(howWeBuild().siteUrl, agents.urls.site);
  assert.equal(howWeBuild([]).name, "Krizaka Agents");
  assert.doesNotMatch(howWeBuild().siteUrl, /github\.io/);
  assert.doesNotMatch(read("lib/how-we-build.ts"), /github\.io|agents\.krizaka\.com/);
});
