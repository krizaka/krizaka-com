#!/usr/bin/env node
/* The built-output guard: no page shows a product's repository nor its internals (krizaka-internal#8029).
   Every text file of the built app (html, rsc, body, txt, xml: pages, JSON-LD, feeds, llms files) is read.
     node scripts/check-no-internals.mjs <dir>   (exit 1 on a hit) */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { org } from "@krizaka/org";

// "In English and French" holds only while both languages are prerendered.
const LOCALES = ["en", "fr"];
const TEXT = /\.(html|rsc|segment\.rsc|body|txt|xml)$/;

export const products = org.members.filter((m) => m.kind === "product");
export const productRepos = products.flatMap((m) => (m.urls.repo ? [m.urls.repo.toLowerCase()] : []));

// What a product keeps private: the names of its modules, ports, workers and runtimes (`sovkora-worker-media`,
// `verikora-api`…): the product's id, a dash, and a technical part. The product's site address is not matched.
const MODULE = /-(?:worker|packs|core|gateway|api|engine|job-service|edge-service|contracts|web|desktop|mobile)\b/i;

/** The internals a text names, lowercased: a product's module and the « ports and adapters » phrase. */
export const internalsOf = (text) => {
  const found = products.flatMap(({ id }) =>
    [...text.matchAll(new RegExp(`\\b${id}-[a-z-]+`, "gi"))].map((m) => m[0]).filter((name) => MODULE.test(name)),
  );
  return [...found, ...(text.match(/\bports? and adapters\b/gi) ?? [])].map((s) => s.toLowerCase());
};

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      yield* files(p);
    } else if (TEXT.test(name)) {
      yield p;
    }
  }
}

/** The built files of `dir` and the problems found, as `<file>: <problem>`. */
export function scan(dir) {
  const all = [...files(dir)];
  const problems = all.flatMap((f) => {
    const text = readFileSync(f, "utf8");
    const lower = text.toLowerCase();
    return [
      ...productRepos.filter((repo) => lower.includes(repo)).map((repo) => `${f}: holds ${repo}`),
      ...internalsOf(text).map((name) => `${f}: names ${name}`),
    ];
  });
  const missing = LOCALES.filter(
    (l) => !all.some((f) => new RegExp(`(?:^|[/.])${l}(?:[/.]|$)`).test(relative(dir, f))),
  );
  return { files: all, problems: [...problems, ...missing.map((l) => `${dir}: no built page in ${l}`)] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) {
    console.error("usage: node scripts/check-no-internals.mjs <dir>");
    process.exit(2);
  }
  const { files: all, problems } = scan(dir);
  problems.forEach((p) => console.log(p));
  console.log(`no-internals check: ${all.length} built file(s), ${problems.length} problem(s).`);
  process.exit(problems.length > 0 || all.length === 0 ? 1 : 0);
}
