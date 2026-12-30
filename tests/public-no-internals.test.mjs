import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { org } from "@krizaka/org";

import { linksOf, renderAt } from "./helpers/render.mjs";

const LOCALES = ["en", "fr"];
const PAGES = [
  ["app/[locale]/page.tsx", ""],
  ["app/[locale]/about/page.tsx", "/about"],
  ["app/[locale]/services/page.tsx", "/services"],
];
// What a product keeps private: its repository, and the names of its modules, ports, workers and runtimes.
const INTERNALS = /sovkora-(?:worker|packs|core|gateway|api)|\b(?:rabbitmq|amqp|flyway)\b|\bports? and adapters\b/i;

const productRepos = () =>
  org.members.filter((m) => m.kind === "product" && m.urls.repo).map((m) => m.urls.repo.toLowerCase());

test("no page shows a product's internals or code", async () => {
  const repos = productRepos();
  assert.ok(repos.length > 0);
  for (const [page, path] of PAGES) {
    for (const locale of LOCALES) {
      const html = await renderAt(page, `/${locale}${path}`, { params: Promise.resolve({ locale }) });
      for (const link of linksOf(html)) {
        const href = String(link.href ?? link).toLowerCase();
        for (const repo of repos) assert.ok(!href.startsWith(repo), `${locale}${path} links ${repo}`);
      }
      assert.doesNotMatch(html, INTERNALS, `${locale}${path} names a product internal`);
    }
  }
});

test("no product architecture data is kept", () => {
  assert.equal(existsSync(new URL("../app/data/architecture.json", import.meta.url)), false);
});
