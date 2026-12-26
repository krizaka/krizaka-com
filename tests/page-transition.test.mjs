// krizaka-internal#8359: a reader goes from page to page, and from one language to the other, without a blank flash; and nothing
// moves for ever. The page change is @krizaka/ui's PageTransition, once, in the locale layout; this site only takes its rise away
// (a public page changes in opacity, nothing moves) and lets the browser cross-fade two full documents.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import postcss from "postcss";

import { cssDecls, cssRoot, cssSelectors, hasCode, importsFrom, jsxAll } from "./helpers/source.mjs";
import { renderAt } from "./helpers/render.mjs";

const LAYOUT = "app/[locale]/layout.tsx";
const WRAPPER = "app/components/RoutePageTransition.tsx";
const BAR = "app/components/SiteBar.tsx";
const CSS = "app/globals.css";
const library = postcss.parse(readFileSync(new URL(import.meta.resolve("@krizaka/ui/motion.css")), "utf8"));

const REDUCED = "(prefers-reduced-motion: reduce)";
const ALLOWED = "(prefers-reduced-motion: no-preference)";
test("an inside link changes the page through one transition, wrapped around the content and nothing else", () => {
  const content = "<RoutePageTransition>{children}</RoutePageTransition>";
  assert.equal(jsxAll(LAYOUT, "RoutePageTransition").length, 1);
  assert.ok(hasCode(LAYOUT, `<div id="contenu" tabIndex={-1}>${content}</div>`));
  assert.ok(importsFrom(WRAPPER, "@krizaka/ui/motion"));
  // Keyed by the address: a section of the same page (#products), a search parameter, never fades the page.
  assert.ok(hasCode(WRAPPER, "<PageTransition routeKey={usePathname()}>{children}</PageTransition>"));
});

test("the page changes in opacity: the library's rise is off, whatever the order of the stylesheets", () => {
  // The library's rule comes twice (globals.css, then blocks.css after it): ours wins by its selector, not by its place.
  const NEW_PAGE = "html::view-transition-new(.kz-page)";
  assert.deepEqual(
    cssSelectors(CSS).filter((selector) => selector.includes("(.kz-page)")),
    [NEW_PAGE],
  );
  const { "animation-name": name } = cssDecls(CSS, NEW_PAGE);
  assert.deepEqual(cssDecls(CSS, "from", { within: `@keyframes ${name}` }), { opacity: "0" });
});

test("a click during the change goes through the pictures to what has none", () => {
  assert.equal(cssDecls(CSS, "::view-transition")["pointer-events"], "none");
});

test("a page left while scrolled fades under the bar, never over it, and the bar keeps its place", () => {
  assert.equal(jsxAll(BAR, "Page", { className: /\[view-transition-name:site-bar\]/ }).length, 1);
  assert.deepEqual(cssDecls(CSS, "::view-transition-group(site-bar)"), { "animation-name": "none" });
});

test("the other language is another document, and two documents cross-fade, only when motion is allowed", () => {
  // The languages share one root layout: through the router, a change of language draws <html> again without its theme, and a
  // reader in light mode saw the bar turn black, then white. A plain link loads the page, themed before its first paint.
  assert.equal(jsxAll(BAR, "NavBar.Language", { linkAs: "{RememberedLink}" }).length, 1);
  assert.equal(jsxAll(BAR, "a", { "...props": true }).length, 1, "RememberedLink is a plain link");
  const found = [];
  cssRoot(CSS).walkAtRules("view-transition", (at) => found.push([at.parent.params, at.nodes.join(";")]));
  assert.deepEqual(found, [[ALLOWED, "navigation: auto"]]);
});

test("with reduced motion the page is there at once: the library cuts every view transition", () => {
  const cuts = [];
  library.walkRules((rule) => {
    if (rule.selector.includes("::view-transition-new(*)")) cuts.push([rule.parent.params, String(rule.nodes[0])]);
  });
  assert.deepEqual(cuts, [[REDUCED, "animation: none !important"]]);
});

/** The classes of the library that run an animation for ever. */
function endlessClasses() {
  const names = new Set();
  library.walkDecls(/^animation(-iteration-count)?$/, ({ value, parent }) => {
    if (!/\binfinite\b/.test(value)) return;
    for (const [, name] of parent.selector.matchAll(/\.([\w-]+)/g)) names.add(name);
  });
  return names;
}

test("at rest nothing on the home runs for ever: not a mark, not a loop of the library", async () => {
  const endless = endlessClasses();
  assert.ok(endless.size > 5, "the library's loops were read");
  for (const locale of ["fr", "en"]) {
    const params = Promise.resolve({ locale });
    const drawn = [
      await renderAt("app/components/SiteBar.tsx", `/${locale}`),
      await renderAt("app/[locale]/page.tsx", `/${locale}`, { params }),
      await renderAt("app/components/SiteFooter.tsx", `/${locale}`),
    ].join("");
    assert.match(drawn, /<svg/, "the marks are drawn");
    // A mark that lives carries its own <style>.
    assert.doesNotMatch(drawn, /\binfinite\b/);
    const worn = [...drawn.matchAll(/\bclass="([^"]*)"/g)].flatMap(([, value]) => value.split(/\s+/));
    assert.deepEqual(
      worn.filter((name) => endless.has(name)),
      [],
    );
  }
});
