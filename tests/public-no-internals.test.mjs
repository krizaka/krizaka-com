// The built site (every page, both languages, layout, JSON-LD, feeds, llms files) shows no product's repository nor internals
// (krizaka-internal#8029). Runs on `.next/` when a build exists (npm run build, CI); skipped on a bare checkout.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { org } from "@krizaka/org";

const BUILD = fileURLToPath(new URL("../.next/server/app", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TEXT = /\.(html|rsc|segment\.rsc|body|txt|xml)$/;

const products = org.members.filter((m) => m.kind === "product");
const productRepos = products.flatMap((m) => (m.urls.repo ? [m.urls.repo.toLowerCase()] : []));
// What a product keeps private: its repository, and the names of its modules, ports, workers and runtimes (`sovkora-worker-media`,
// `verikora-api`…): the product's id, a dash, and a technical part. The product's site address is not matched.
const MODULE = /-(?:worker|packs|core|gateway|api|engine|job-service|edge-service|contracts|web|desktop|mobile)\b/;
const internalsOf = (text) => {
  const found = products.flatMap(({ id }) =>
    [...text.matchAll(new RegExp(`\\b${id}-[a-z-]+`, "g"))].map((m) => m[0]).filter((name) => MODULE.test(name)),
  );
  return [...found, ...(text.match(/\bports? and adapters\b/gi) ?? [])];
};

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (TEXT.test(name)) yield p;
  }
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
  assert.deepEqual(internalsOf("krizaka-spring-boot-starter-rabbitmq and Flyway"), []);
});

test("no page shows a product's internals or code", { skip: !existsSync(BUILD) }, () => {
  const all = [...files(BUILD)];
  assert.ok(
    all.some((f) => f.includes("fr")),
    "the French pages are in the build",
  );
  for (const f of all) {
    const text = readFileSync(f, "utf8");
    const lower = text.toLowerCase();
    for (const repo of productRepos) assert.ok(!lower.includes(repo), `${f} holds ${repo}`);
    assert.deepEqual(internalsOf(text), [], `${f} names a product internal`);
  }
});

test("no product architecture data is kept", () => {
  assert.equal(existsSync(join(ROOT, "app/data/architecture.json")), false);
  // The generator's signature, in any tracked file: a copy elsewhere would carry it.
  const tracked = execFileSync("git", ["ls-files", "-z", "--", "app", "lib", "content", "messages", "public"], {
    cwd: ROOT,
  })
    .toString()
    .split("\0")
    .filter((f) => /\.(json|ts|tsx|mjs|md)$/.test(f) && f !== "tests/public-no-internals.test.mjs");
  for (const f of tracked) {
    assert.doesNotMatch(readFileSync(join(ROOT, f), "utf8"), /generated from code by scripts\/generate-docs\.mjs/, f);
  }
});
