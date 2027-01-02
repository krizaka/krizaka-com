import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";

// Founder decision, 2026-11-05: no founder name on any public page, but « À propos », which has one row for it since his decision
// of 2027-01-01 (krizaka-internal#8892). The name lives in lib/about.ts and in the tests, never in a public message.
const NAMES = ["Oussama", "Abid"];
const rx = new RegExp(`\\b(${NAMES.join("|")})\\b`, "i");

function textFiles(dir) {
  const root = new URL(`../${dir}/`, import.meta.url);
  return readdirSync(root, { recursive: true })
    .filter((f) => /\.(json|md|txt|mdx)$/.test(f))
    .map((f) => [`${dir}/${f}`, readFileSync(new URL(f, root), "utf8")]);
}

test("the founder's name is in no message and no content file", () => {
  for (const [file, text] of [...textFiles("messages"), ...textFiles("content")]) {
    assert.doesNotMatch(text, rx, `${file} names the founder`);
  }
});

test("the llms files, built or rendered, carry no founder name", () => {
  const built = [
    "public/llms.txt",
    "public/llms-full.txt",
    ".next/server/app/llms.txt.body",
    ".next/server/app/llms-full.txt.body",
  ];
  for (const f of built) {
    const p = new URL(`../${f}`, import.meta.url);
    if (existsSync(p)) assert.doesNotMatch(readFileSync(p, "utf8"), rx, `${f} names the founder`);
  }
});

test("the founder's name is only on the About page", () => {
  const root = new URL("../", import.meta.url);
  const code = ["app", "lib"].flatMap((dir) =>
    readdirSync(new URL(`${dir}/`, root), { recursive: true })
      .map((f) => `${dir}/${f}`)
      .filter((f) => /\.(ts|tsx|json)$/.test(f) && statSync(new URL(f, root)).isFile()),
  );
  const holding = (pattern) => code.filter((f) => pattern.test(readFileSync(new URL(f, root), "utf8"))).sort();
  // lib/changelog.ts holds the name to take it out of the public changelog.
  assert.deepEqual(holding(rx), ["lib/about.ts", "lib/changelog.ts"]);
  assert.deepEqual(holding(/\bFOUNDER\b/), ["app/[locale]/about/page.tsx", "lib/about.ts"]);
});

test("no page says that the company was founded by a person", () => {
  for (const l of ["en", "fr"]) {
    const t = readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8");
    assert.doesNotMatch(t, /fondée par|founded by|fondé par/i, `${l}: no « founded by »`);
  }
});
