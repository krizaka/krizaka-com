import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { family } from "@krizaka/org";
import { BLOG_HOME } from "../lib/site.ts";
import { misplaced, SITE_AREA_NAMES } from "../scripts/bunny-layout.mjs";
import { linksOf, renderAt } from "./helpers/render.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const messages = (l) => JSON.parse(read(`messages/${l}.json`));

test("only the footer's family strip links to the blog (founder, 2026-11-01): not the bar", async () => {
  assert.match(read("lib/site.ts"), /BLOG_URL = "https:\/\/blog\.krizaka\.com"/);
  for (const f of ["app/components/SiteBar.tsx", "lib/nav.ts", "lib/footer.ts"])
    assert.doesNotMatch(read(f), /BLOG_URL|blog/i, f);
  // The strip's blog is the org's (lib/family.ts).
  for (const l of ["en", "fr"]) {
    const strip = await renderAt("app/components/FamilyStrip.tsx", `/${l}`, { locale: l, current: "krizaka" });
    assert.equal(linksOf(strip).filter((link) => link.href === "https://blog.krizaka.com").length, 1, l);
  }
  for (const l of ["en", "fr"]) assert.equal(messages(l).site.menu.blog, undefined, `${l}: menu.blog`);
});

test("the blog's address is one rule: English at its root, French under /fr", () => {
  assert.deepEqual(BLOG_HOME, { en: "https://blog.krizaka.com/", fr: "https://blog.krizaka.com/fr/" });
  assert.equal(BLOG_HOME.en, `${family.find((member) => member.kind === "blog").urls.site}/`, "the org's address");
  // A page or a redirect that writes the address itself would miss the rule.
  for (const f of ["app/[locale]/about/page.tsx", "lib/product-redirects.ts"]) {
    assert.match(read(f), /BLOG_HOME/, f);
    assert.doesNotMatch(read(f), /https:\/\/blog\./, f);
  }
});

test("the home has no blog section any more (two views, 2026-10-17): the blog is reached from the footer", () => {
  assert.doesNotMatch(read("app/[locale]/page.tsx"), /LatestPosts/);
  for (const f of ["app/components/home/LatestPosts.tsx", "lib/blog-posts.ts", "lib/blog-feed.ts"])
    assert.ok(!existsSync(new URL(`../${f}`, import.meta.url)), `${f} came back`);
  for (const l of ["en", "fr"]) assert.equal(messages(l).site.home.blog, undefined, `${l}: site.home.blog`);
});

test("the blog's images live under site/blog/<post>/ of the Bunny zone", () => {
  assert.ok(SITE_AREA_NAMES.includes("blog"));
  assert.equal(misplaced("site/blog/measured-not-promised/cover.3f2a9c1b7e.webp"), null);
  assert.ok(misplaced("site/blog/cover.png"));
});
