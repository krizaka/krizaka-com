import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";

import "./helpers/render.mjs";

const { match } = createRequire(import.meta.url)("path-to-regexp");
const { default: config } = await import("@/next.config");

// The story and the films left krizaka.com (krizaka-internal#8104): « À propos » answers for the first, nothing replaces the others.
const LOCALES = ["fr", "en"];
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const rules = (await config.redirects()).map((rule) => ({ ...rule, matches: match(rule.source) }));

/** Where an address goes for a browser that asks for `language`: the first rule that takes it, its parameters filled. */
const go = (path, language = "") => {
  const rule = rules.find((r) => {
    const conditions = r.has ?? [];
    return r.matches(path) && conditions.every((c) => new RegExp(c.value).test(language));
  });
  if (!rule) return undefined;
  const { params } = rule.matches(path);
  const to = rule.destination.replace(/:(\w+)/g, (_, name) => params[name]);
  return { to, status: rule.statusCode ?? (rule.permanent ? 308 : 307) };
};

test("the story leads to the About page in one hop", () => {
  for (const [path, language, to] of [
    ["/story", "fr-CA,fr;q=0.9,en;q=0.8", "/fr/about"],
    ["/story", "", "/fr/about"],
    ["/story", "en-US,en;q=0.9", "/en/about"],
    ["/fr/story", "en-US,en;q=0.9", "/fr/about"],
    ["/en/story", "", "/en/about"],
  ]) {
    assert.deepEqual(go(path, language), { to, status: 308 }, `${path} (${language})`);
    assert.equal(go(to), undefined, `${to} is a page, not a second hop`);
  }
  assert.ok(existsSync("app/[locale]/about/page.tsx"));
  assert.ok(!existsSync("app/[locale]/story"), "the story came back");
});

test("a caption address is not redirected", () => {
  for (const locale of LOCALES)
    for (const rest of ["captions/verikora", "opengraph-image", "film.vtt"])
      assert.equal(go(`/${locale}/story/${rest}`), undefined, rest);
});

test("a film address answers 404", () => {
  for (const id of ["montrer-son-travail", "dossier-nadia", "dossier-sam", "dossier-theo", "family"])
    for (const path of [`/films/${id}`, ...LOCALES.map((locale) => `/${locale}/films/${id}`)])
      assert.equal(go(path), undefined, path);
  assert.ok(!existsSync("app/[locale]/films"), "the watch pages came back");
});

test("CI asks the container for the new answers", () => {
  const smoke = read("scripts/ci-container-smoke.sh");
  for (const line of [
    "EXPECT=308 check http://localhost:3000/en/story",
    "EXPECT=404 check http://localhost:3000/en/films/montrer-son-travail",
    "EXPECT=404 check http://localhost:3000/en/story/captions/verikora",
  ])
    assert.ok(smoke.split("\n").includes(line), line);
});

test("the sitemap has no story and no film", async () => {
  const { default: sitemap } = await import("@/app/sitemap");
  const entries = sitemap();
  assert.ok(entries.length > 0);
  for (const entry of entries) {
    assert.doesNotMatch(entry.url, /\/(?:story|films)(?:\/|$)/);
    assert.equal(entry.videos, undefined, entry.url);
  }
});

// `cdn-assets prune` deletes from Bunny what the manifest no longer names: the films left the pages, not the library.
test("the files of the films are kept", () => {
  const kept = JSON.parse(read("tests/fixtures/films-kept.json"));
  const { files } = JSON.parse(read("lib/cdn-manifest.json"));
  assert.ok(kept.length > 0);
  assert.deepEqual(
    kept.filter((path) => !(path in files)),
    [],
  );
});

test("the words of the story and the films are gone", () => {
  for (const locale of LOCALES) {
    const { site } = JSON.parse(read(`messages/${locale}.json`));
    assert.equal(site.story, undefined, `${locale}: site.story`);
    for (const key of ["films", "engine", "visuals", "showcase", "direction"])
      assert.equal(site.home[key], undefined, `${locale}: site.home.${key}`);
  }
});
