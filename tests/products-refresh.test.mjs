import { test } from "node:test";
import assert from "node:assert/strict";
import retiredIds from "../lib/retired-product-ids.json" with { type: "json" };
import { existsSync, readFileSync } from "node:fs";
import { openSourceRepositories } from "../lib/repository-catalogue.ts";
import { isOperatedPackage, packageRows } from "../lib/package-catalogue.ts";
import { howItFits } from "../lib/how-it-fits.ts";

// 2026-10-26 (Oussama): /open-source lists only what is open source — the products are operated by Krizaka. The home names the
// four libraries in one line each (krizaka-internal#8102).
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const PRODUCTS = ["sovkora", "verikora", "folioviv"];

test("the home has no library card: the stack rows are gone", () => {
  const home = read("app/[locale]/page.tsx");
  assert.doesNotMatch(home, /OpenStack|StackCards|StackRow/);
  assert.doesNotMatch(read("lib/home.ts"), /"stack"/);
});

test("no product in the open-source repositories", () => {
  const repos = [
    "krizaka-ui",
    "krizaka-ts",
    "krizaka-build",
    "sovkora",
    "sovkora-cli",
    "sovkora-edge-service",
    "verikora",
    "folioviv",
    "template-next-app",
  ].map((name) => ({ name, archived: false }));
  assert.deepEqual(
    openSourceRepositories(repos, PRODUCTS).map((r) => r.name),
    ["krizaka-ui", "krizaka-ts", "krizaka-build", "template-next-app"],
  );
});

test("no product package in the open-source packages", () => {
  const snapshot = {
    npm: {
      "@krizaka/ui": "1.0.0",
      "@krizaka/orazaka-cli": "1.0.0",
      "@krizaka/orazaka-shared": "1.0.0",
      "@krizaka/orazaka-client": "1.0.0",
    },
    npmMeta: {
      "@krizaka/ui": { repository: "https://github.com/krizaka/krizaka-ui" },
      "@krizaka/orazaka-cli": { repository: "https://github.com/krizaka/sovkora-cli" },
      "@krizaka/orazaka-shared": { repository: "https://github.com/krizaka/sovkora-ui-kit" },
      "@krizaka/orazaka-client": { repository: "https://github.com/krizaka/krizaka-ts" },
    },
    maven: {},
  };
  const names = packageRows(snapshot, [], "https://java.example", PRODUCTS).map((r) => r.name);
  assert.deepEqual(
    names,
    ["@krizaka/orazaka-client", "@krizaka/ui"],
    "a library stays, even one that talks to a product",
  );
});

test("how it fits has no product and no engine layer", () => {
  const layers = howItFits({ sovkora: { npm: ["@krizaka/ui"], maven: ["krizaka-bom"] } }, {}, {});
  assert.deepEqual(Object.keys(layers), ["blocks", "services"]);
  assert.match(read("app/[locale]/docs/HowItFits.tsx"), /os-fits/);
  assert.doesNotMatch(read("app/[locale]/docs/HowItFits.tsx"), /ProductLogo|brand-/);
});

test("the open-source page and its tables name no product, claim no licence for one", () => {
  const page = read("app/[locale]/docs/page.tsx");
  assert.match(
    page,
    /publicRepositoryCount\(\)/,
    "one count, the organisation's public repositories, as the home says",
  );
  assert.doesNotMatch(page, /ProductStackTable|ENGINE_USES|runs-on/);
  const tables = read("app/[locale]/docs/OpenSourceTables.tsx");
  assert.doesNotMatch(tables, /id: "product"|usedBy/);
  for (const lang of ["en", "fr"]) {
    const o = JSON.parse(read(`messages/${lang}.json`)).site.openSource;
    assert.equal(o.repositories.product, undefined, lang);
    assert.equal(o.runs, undefined, lang);
    const words = JSON.stringify([o.title, o.lead, o.fits, o.repositories]);
    for (const name of ["Sovkora", "Verikora", "Folioviv"])
      assert.doesNotMatch(words, new RegExp(name), `${lang}: ${name}`);
  }
  assert.match(JSON.parse(read("messages/en.json")).site.openSource.lead, /operated by Krizaka/);
});

test("a package published before the renames still names its repository by the retired id: it stays an operated product's, out of the open-source list", () => {
  const [retired] = Object.keys(retiredIds);
  const snapshot = {
    npm: { "@krizaka/ui": "3.0.0", "@krizaka/old-product-kit": "1.0.0" },
    npmMeta: {
      "@krizaka/ui": { repository: "https://github.com/krizaka/krizaka-ui" },
      "@krizaka/old-product-kit": { repository: `https://github.com/krizaka/${retired}-ui-kit` },
    },
    maven: {},
  };
  const names = packageRows(snapshot, [], "https://java.example", PRODUCTS).map((r) => r.name);
  assert.deepEqual(names, ["@krizaka/ui"]);
});

test("llms.txt lists the open-source packages the way /open-source does: an operated product's own packages are left out", () => {
  const [retired] = Object.keys(retiredIds);
  const meta = {
    "@krizaka/ui": { repository: "https://github.com/krizaka/krizaka-ui" },
    "@krizaka/product-kit": { repository: "https://github.com/krizaka/sovkora-ui-kit" },
    "@krizaka/old-product-kit": { repository: `https://github.com/krizaka/${retired}-ui-kit` },
  };
  assert.deepEqual(
    Object.keys(meta).filter((name) => isOperatedPackage(meta, name, ["sovkora"])),
    ["@krizaka/product-kit", "@krizaka/old-product-kit"],
  );
  assert.match(
    readFileSync(new URL("../lib/llms.ts", import.meta.url), "utf8"),
    /!isOperatedPackage\(data\.npmMeta, name, PRODUCT_IDS\)/,
  );
});
