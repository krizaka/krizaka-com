import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the canonical host is www, and nothing else hard-codes the apex", () => {
  assert.match(read("lib/site.ts"), /SITE_URL = "https:\/\/www\.krizaka\.com"/);
  assert.doesNotMatch(read("app/[locale]/layout.tsx"), /"https:\/\/krizaka\.com/);
});

test("the home title is the company's; its description names the products and the stack", () => {
  const home = read("app/[locale]/page.tsx");
  assert.match(home, /title: "Krizaka — open-source software studio in Montréal",/);
  assert.match(home, /title: "Krizaka — studio logiciel open source à Montréal",/);
  for (const p of ["Krizaka UI", "Krizaka Java", "Sovkora", "Verikora", "Folioviv"]) assert.ok(home.includes(p), p);
});

test("the Organization is in Montréal and points to GitHub", async () => {
  const graph = read("lib/structured-data.ts");
  assert.match(graph, /addressLocality: "Montréal"/);
  assert.match(
    graph,
    /sameAs: \[GITHUB_ORG_URL, NPM_ORG_URL, \.\.\.org\.links\.social\.map\(/,
    "the social accounts come from @krizaka/org",
  );
  assert.doesNotMatch(graph, /instagram\.com/);
  // sameAs spreads every account of @krizaka/org: LinkedIn is one of them since @krizaka/org 1.2 (krizaka-internal#3141).
  const { org } = await import("@krizaka/org");
  assert.ok(
    org.links.social.some((s) => s.url === "https://www.linkedin.com/company/krizaka-technologies-inc"),
    "LinkedIn reaches sameAs",
  );
});

test("the Organization owns the products and the open-source sites, each published by it", async () => {
  const sd = read("lib/structured-data.ts");
  assert.match(sd, /owns: owned\.map/);
  const { familyMembers, familyNode } = await import("../lib/family-nodes.ts");
  const nodes = familyMembers().map((m) => familyNode(m, "d"));
  for (const url of [
    "https://www.sovkora.com",
    "https://www.verikora.com",
    "https://www.folioviv.com",
    "https://java.krizaka.com",
  ]) {
    assert.ok(
      nodes.some((n) => n.url === url),
      `${url} is owned by the Organization`,
    );
  }
  assert.ok(
    nodes.every(
      (n) =>
        n.publisher["@id"] === "https://www.krizaka.com/#organization" || n.publisher["@id"].endsWith("/#organization"),
    ),
  );
});

test("every page has an Open Graph image (each page its own: tests/og-card.test.mjs)", () => {
  assert.match(read("app/[locale]/opengraph-image.tsx"), /pageShareImage\("home"\)/);
  assert.match(read("lib/og-card.tsx"), /new ImageResponse\(/);
});
