import assert from "node:assert/strict";
import { test } from "node:test";
import { family } from "@krizaka/org";

import { linksOf, renderAt } from "./helpers/render.mjs";

// The family strip of the footer (krizaka-internal#8101): the members and their addresses are @krizaka/org's.
const LIBRARIES = ["Krizaka UI", "Krizaka Java", "Krizaka TypeScript", "Krizaka Rust"];
const strip = (path) =>
  renderAt("app/components/FamilyStrip.tsx", path, { locale: path.split("/")[1], current: "krizaka" });

test("the strip has the six marks, the blog and the four libraries", async () => {
  for (const [locale, blog] of [
    ["fr", "Blogue"],
    ["en", "Blog"],
  ]) {
    const html = await strip(`/${locale}`);
    const names = [...html.matchAll(/<li>(.*?)<\/li>/gs)].map(([, li]) =>
      li
        .replaceAll(/<svg.*?<\/svg>/gs, "")
        .replaceAll(/<[^>]+>/g, "")
        .trim(),
    );
    assert.deepEqual(names, [
      "Krizaka",
      "Sovkora",
      "Verikora",
      "Folioviv",
      "Kridoc",
      "Krizaka Agents",
      blog,
      ...LIBRARIES,
    ]);
    assert.equal(html.match(/<svg\b/g).length, 6, "one mark per member that has one");
    assert.doesNotMatch(html, /Lab/);
    for (const { href, text } of linksOf(html)) {
      const member = family.find((m) => m.name === text || (m.kind === "blog" && text === blog));
      assert.equal(href, member.urls.site, `${text}: the org's address`);
    }
  }
});

test("the current site is not a link", async () => {
  const html = await strip("/fr");
  assert.match(html, /<span[^>]*aria-current="page"[^>]*>.*?Krizaka<\/span>/s);
  assert.equal(html.match(/aria-current/g).length, 1);
  assert.ok(!linksOf(html).some((link) => link.text === "Krizaka"));
  assert.equal(linksOf(html).length, 10, "every other member is a link");
});

test("a member's line reads beside its name, without repeating it, in the page's typography", async () => {
  const { PRODUCTS, LIBRARIES: libraries, sentenceOf } = await import("@/lib/family.ts");
  assert.deepEqual(
    PRODUCTS.map((m) => m.name),
    ["Sovkora", "Verikora", "Folioviv", "Kridoc", "Krizaka Agents"],
  );
  assert.deepEqual(
    libraries.map((m) => m.name),
    LIBRARIES,
  );
  for (const member of [...PRODUCTS, ...libraries])
    for (const locale of ["fr", "en"]) {
      const line = sentenceOf(member, locale);
      assert.match(line, /^\p{Lu}/u, `${member.id}: starts with a capital`);
      assert.ok(!line.startsWith(`${member.name} :`) && !line.startsWith(`${member.name}:`), line);
      assert.doesNotMatch(line, /\p{L}'\p{L}/u, "a curly apostrophe");
    }
});
