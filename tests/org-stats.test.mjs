import assert from "node:assert/strict";
import { test } from "node:test";
import { org } from "@krizaka/org";

import "./helpers/render.mjs";

const { familyNodes } = await import("@/lib/family-nodes");
const { LLMS_FILES, renderLlms } = await import("@/lib/llms");

// Without the GitHub snapshot the site lists the organisation's repositories only: every repository it lists (the JSON-LD
// `codeRepository`, the `Source:` lines of llms.txt) is a library's, never a product's.
const productRepos = org.members
  .filter((m) => m.kind === "product" && m.urls.repo)
  .map((m) => m.urls.repo.toLowerCase());
const sourcesOf = (text) => [...text.matchAll(/Source: (\S+)/g)].map((match) => match[1].toLowerCase());

test("the fallback lists no product repository", () => {
  assert.ok(productRepos.length > 0);
  for (const locale of ["en", "fr"]) {
    const listed = familyNodes(locale).flatMap((node) => (node.codeRepository ? [node.codeRepository] : []));
    assert.ok(listed.length > 0, `${locale}: the libraries' repositories are listed`);
    for (const repo of listed)
      assert.ok(!productRepos.some((p) => repo.toLowerCase().startsWith(p)), `${locale} JSON-LD lists ${repo}`);
  }
  for (const file of LLMS_FILES) {
    const listed = sourcesOf(renderLlms(file));
    assert.ok(listed.length > 0, `${file}: the libraries' sources are listed`);
    for (const repo of listed) assert.ok(!productRepos.some((p) => repo.startsWith(p)), `${file} lists ${repo}`);
  }
});
