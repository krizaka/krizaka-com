import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import {
  HEADING_FOCUS_TIMEOUT_MS,
  PAGES,
  VIEWPORTS,
  arrivalProblems,
  footerProblems,
  headingFocus,
  headingHasFocus,
} from "../scripts/arrival-lib.mjs";
import { linksOf, renderAt } from "./helpers/render.mjs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

// Peer review of /story (2026-10-21): « from the footer, Our story doesn't go to the top, so they don't know they're on
// the page ». Root cause: the footer's links were unprefixed (/story), answered by a 307 from proxy.ts, and Next.js skips
// its scroll-to-top for a navigation that went through a redirect. check-arrival.mjs clicks every footer link in a real
// browser; the judgement is pure and tested here.
const c = { vp: "desktop", from: "/en", label: "About", href: "/en/about" };
const landed = {
  scrollY: 0,
  h1: "One studio.",
  h1Visible: true,
  h1Focused: true,
  focus: "h1",
  hasFooterLink: true,
  current: "page",
};

test("an arrival at the top, heading in view and focused, footer link current, passes", () => {
  assert.deepEqual(arrivalProblems(c, landed), []);
});

test("the bug of 2026-10-21 fails: landing mid-page with the heading out of view", () => {
  const lines = arrivalProblems(c, {
    ...landed,
    scrollY: 4890,
    h1Visible: false,
    h1Focused: false,
    focus: "a",
    current: null,
  });
  assert.equal(lines.length, 4);
  assert.match(lines.join("\n"), /lands at scrollY 4890/);
  assert.match(lines.join("\n"), /h1 is not in view/);
  assert.match(lines.join("\n"), /focus is not on the h1/);
  assert.match(lines.join("\n"), /aria-current="page"/);
});

// krizaka-internal#8102: a navigation draws the page's metadata again, and a reader who chose the dark theme on a light system
// got a light bar over a dark page.
test("the browser's frame keeps the theme the reader chose after a navigation", () => {
  const [light, dark] = ["rgb(251, 251, 250)", "rgb(17, 19, 24)"];
  assert.deepEqual(arrivalProblems(c, { ...landed, frame: dark, paper: dark }), []);
  assert.match(arrivalProblems(c, { ...landed, frame: light, paper: dark })[0], /theme-color lost the reader's choice/);
  const check = read("scripts/check-arrival.mjs");
  assert.match(check, /colorScheme: "light"/);
  assert.match(check, /localStorage\.setItem\("kz-theme", "dark"\)/);
  // Next draws a page's metadata again after the navigation, at a moment no effect can wait for: the frame is the layout's.
  assert.doesNotMatch(read("app/[locale]/layout.tsx"), /themeColor/, "never the page's metadata");
  assert.doesNotMatch(read("app/components/SiteTheme.tsx"), /useEffect|document\./, "drawn, never patched");
});

test("a link to an anchor lands on its section, not at the top", () => {
  const a = { ...c, href: "/en#products" };
  assert.deepEqual(arrivalProblems(a, { scrollY: 900, targetInView: true }), []);
  assert.match(arrivalProblems(a, { scrollY: 0, targetInView: false })[0], /section #products is not in view/);
});

// krizaka-internal#8904: Next.js 16.5 shows the page about 0.3 s after its address, and the check read the page before.
test("the check waits for the heading's focus, one second at most", async () => {
  const on = (tagName) => headingHasFocus(undefined, { document: { activeElement: tagName ? { tagName } : null } });
  assert.deepEqual([on("H1"), on("A"), on("BODY"), on(null)], [true, false, false, false]);
  assert.ok(HEADING_FOCUS_TIMEOUT_MS <= 1000);
  const asked = [];
  await headingFocus({ waitForFunction: async (...args) => asked.push(args) });
  assert.equal(asked[0][0], headingHasFocus);
  assert.equal(asked[0][2].timeout, HEADING_FOCUS_TIMEOUT_MS);
});

test("a focus that never comes is left to the judgement, which fails it; another error is not hidden", async () => {
  const failing = (name) => ({
    waitForFunction: async () => {
      throw Object.assign(new Error(name), { name });
    },
  });
  await headingFocus(failing("TimeoutError"));
  assert.match(arrivalProblems(c, { ...landed, h1Focused: false, focus: "a" })[0], /focus is not on the h1/);
  await assert.rejects(headingFocus(failing("TypeError")), /TypeError/);
});

test("a click that never arrives is a failure, not a pass", () => {
  assert.match(arrivalProblems(c, { error: "Timeout" })[0], /Timeout/);
});

test("one footer landmark per page; two or none fail", () => {
  assert.deepEqual(footerProblems("/en/about", { contentinfo: 1, footer: 1 }), []);
  assert.match(footerProblems("/en/about", { contentinfo: 2, footer: 2 }).join("\n"), /2 contentinfo/);
  assert.match(footerProblems("/en/about", { contentinfo: 0, footer: 1 })[0], /0 contentinfo/);
  for (const page of ["/en/about", "/fr/about"]) assert.ok(PAGES.includes(page), page);
  assert.equal(VIEWPORTS.length, 2);
});

test("the footer's internal links carry the locale, and its own page is aria-current", async () => {
  // Rendered: an unprefixed link would go through proxy.ts's 307.
  for (const locale of ["fr", "en"]) {
    const internal = linksOf(await renderAt("app/components/SiteFooter.tsx", `/${locale}/about`)).filter((l) =>
      l.href.startsWith("/"),
    );
    assert.deepEqual(
      internal.map((l) => l.href),
      ["services", "about", "changelog", "contact", "privacy", "terms"].map((page) => `/${locale}/${page}`),
    );
    assert.deepEqual(
      internal.filter((l) => l.current === "page").map((l) => l.href),
      [`/${locale}/about`],
    );
  }
  const [privacy] = linksOf(await renderAt("app/components/SiteFooter.tsx", "/fr/privacy")).filter((l) => l.current);
  assert.equal(privacy.href, "/fr/privacy", "a legal page too");
});

test("the locale layout mounts RouteArrival: scroll to 0 and focus on the h1, when the page (not the language, not an anchor) changes", () => {
  const layout = read("app/[locale]/layout.tsx");
  assert.match(layout, /<RouteArrival \/>/);
  const arrival = read("app/components/RouteArrival.tsx");
  assert.match(arrival, /window\.scrollTo\(0, 0\)/);
  assert.match(arrival, /heading\.focus\(\{ preventScroll: true \}\)/);
  assert.match(arrival, /globalThis\.location\.hash/);
  assert.match(arrival, /withoutLocale\(before\) === withoutLocale\(pathname\)/);
});

test("no page renders a footer of its own, whatever its folder", () => {
  const walk = (dir) =>
    readdirSync(new URL(`../${dir}/`, import.meta.url)).flatMap((name) => {
      const rel = `${dir}/${name}`;
      return statSync(new URL(`../${rel}`, import.meta.url)).isDirectory() ? walk(rel) : [rel];
    });
  const offenders = walk("app").filter(
    (f) =>
      f.endsWith(".tsx") &&
      !["app/components/SiteFooter.tsx", "app/[locale]/layout.tsx"].includes(f) &&
      /<footer\b|<SiteFooter\b/.test(read(f)),
  );
  assert.deepEqual(offenders, []);
});

test("CI runs the arrival check against the container", () => {
  // The pipeline is the org's node-ci.yml; the container job runs this repository's smoke script against the image.
  assert.match(read(".github/workflows/ci.yml"), /container-smoke: scripts\/ci-container-smoke\.sh/);
  assert.match(
    read("scripts/ci-container-smoke.sh"),
    /node scripts\/check-arrival\.mjs --base http:\/\/localhost:3000/,
  );
});

test("« le cadre » (2026-11-05): a ring on the focused h1 fails; none passes", () => {
  assert.deepEqual(arrivalProblems(c, { ...landed, h1Outline: "none" }), []);
  assert.match(arrivalProblems(c, { ...landed, h1Outline: "solid" }).join("\n"), /wears a ring/);
});
