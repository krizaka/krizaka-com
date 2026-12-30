// The built site (every page, both languages, layout, JSON-LD, feeds, llms files) shows no product's repository nor internals
// (krizaka-internal#8029). The scan is scripts/check-no-internals.mjs, chained in `npm run build` after `next build`;
// here it runs on fixture folders, so the guard itself is proved in CI's test step.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { internalsOf, productRepos, products, scan } from "../scripts/check-no-internals.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

function site(pages) {
  const dir = mkdtempSync(join(tmpdir(), "no-internals-"));
  for (const [name, text] of Object.entries(pages)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
}

test("the internals matcher knows a product's modules and lets a library through", () => {
  assert.ok(products.length > 0 && productRepos.length > 0);
  for (const name of [
    "sovkora-worker-media",
    "sovkora-engine",
    "sovkora-job-service",
    "verikora-api",
    "folioviv-core",
  ]) {
    assert.deepEqual(internalsOf(`the ${name} runs`), [name]);
  }
  assert.deepEqual(internalsOf("the Sovkora-Worker runs"), ["sovkora-worker"]);
  assert.deepEqual(internalsOf("krizaka-spring-boot-starter-rabbitmq and Flyway"), []);
});

test("no page shows a product's internals or code", () => {
  const dirs = [];
  const fixture = (pages) => {
    const dir = site(pages);
    dirs.push(dir);
    return dir;
  };
  try {
    const clean = scan(fixture({ "en.html": "<p>Sovkora, by Krizaka</p>", "fr/index.html": "<p>Krizaka</p>" }));
    assert.equal(clean.files.length, 2);
    assert.deepEqual(clean.problems, []);

    assert.ok(productRepos.length > 0, "a product repository is known: the repository check has something to guard");
    const bad = scan(
      fixture({
        "en.html": `<a href="${productRepos[0]}">code</a>`,
        "fr/index.html": "<p>le sovkora-worker-media</p>",
        "feed.xml": "<p>ports and adapters</p>",
      }),
    );
    assert.equal(bad.problems.length, 3);
    assert.match(bad.problems.join("\n"), /holds/);
    assert.match(bad.problems.join("\n"), /sovkora-worker-media/);
    assert.match(bad.problems.join("\n"), /ports and adapters/);

    const noFrench = scan(fixture({ "en.html": "<p>Krizaka</p>" }));
    assert.deepEqual(
      noFrench.problems.map((p) => p.replace(/^.*: /, "")),
      ["no built page in fr"],
    );
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  }
});

test("the build chains the built-pages scan", () => {
  const build = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).scripts.build;
  assert.match(build, /next build && .*check-no-internals\.mjs \.next\/server\/app/);
});

test("no product architecture data is kept", () => {
  assert.equal(existsSync(join(ROOT, "app/data/architecture.json")), false);
  // The generator's signature, in any tracked file: a copy elsewhere would carry it.
  const tracked = execFileSync("git", ["ls-files", "-z", "--", "app", "lib", "content", "messages", "public"], {
    cwd: ROOT,
  })
    .toString()
    .split("\0")
    .filter((f) => /\.(json|ts|tsx|mjs|md)$/.test(f));
  for (const f of tracked) {
    assert.doesNotMatch(readFileSync(join(ROOT, f), "utf8"), /generated from code by scripts\/generate-docs\.mjs/, f);
  }
});
