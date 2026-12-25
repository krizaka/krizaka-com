import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calls,
  constString,
  cssDecls,
  exportedNames,
  hasCode,
  identifiers,
  importsOf,
  jsx,
  read,
  records,
  strings,
} from "./helpers/source.mjs";

// The cards of the open-source stack, drawn on /story (app/components/home/OpenStack.tsx) until its redesign
// (krizaka-internal#8104). The home names the libraries in one line each (tests/home-page.test.mjs).
const messages = (lang) => JSON.parse(read(`messages/${lang}.json`));

// « Build with our open source » (2026-10-20): the stack put forward and playable — Krizaka UI's real components,
// Krizaka Lab's flow with two of the lab's settings, Krizaka Java's BOM — every version and figure read at build.
test("the open-source section: three playable tiles, versions and downloads read at build, one primary action", () => {
  const stack = read("app/components/home/OpenStack.tsx");
  assert.match(stack, /<UiShowcase/);
  assert.match(stack, /<MotionPlayground/);
  assert.match(stack, /<CodeTabs/);
  assert.match(stack, /npmDownloads\(ui\.coordinate\)/);
  assert.match(stack, /mavenVersion\("krizaka-bom"\)/);
  assert.match(stack, /publishedVersion\(ui\.coordinate\)/);
  assert.doesNotMatch(stack, /\d+\.\d+\.\d+/, "no version typed by hand");
  // Krizaka UI's picture (Oussama, 2026-10-23): one real composition of the kit — a card with an avatar, a meter, a row
  // of chips, a switch and a button — never a row of button variants, never a chart of its own.
  const ui = read("app/components/home/playground/UiShowcase.tsx");
  for (const piece of [
    "@krizaka/ui/avatar",
    "@krizaka/ui/button",
    "@krizaka/ui/card",
    "@krizaka/ui/chip",
    "@krizaka/ui/meter",
    "@krizaka/ui/switch",
  ])
    assert.match(ui, new RegExp(piece), piece);
  assert.doesNotMatch(ui, /@krizaka\/charts|Sparkline|variant="(secondary|ghost)"/, "no chart, no row of variants");
  assert.match(
    ui,
    /<CardRoot[^>]*role="img" aria-label=\{w\.label\} inert/,
    "the composed piece is an inert picture, named for assistive technology",
  );
  assert.doesNotMatch(
    ui,
    /Card\.Root|Card\.Body|Chip\.Group/,
    "a Server Component imports the named components: a compound's property is undefined through a client reference",
  );
  assert.match(
    ui,
    /<figcaption className="kz-showcase-caption">\{w\.downloads\}/,
    "the real figure line stays outside the picture, so it is read",
  );
  assert.doesNotMatch(ui, /onValueChange|onCheckedChange|onClick/, "a still picture: nothing to operate");
  assert.doesNotMatch(
    ui,
    /"use client"|var\(--kz|#[0-9a-f]{3,6}\b/i,
    "published components only, no colour of its own",
  );
  for (const lang of ["en", "fr"]) {
    const w = messages(lang).site.home.stack.ui.showcase;
    assert.deepEqual(
      Object.keys(w),
      ["label", "person", "meter", "teams", "digest", "invite"],
      `${lang}: showcase words`,
    );
    assert.equal(w.teams.items.length, 3, `${lang}: three chips`);
    assert.equal(messages(lang).site.home.stack.ui.trend, undefined, `${lang}: no sparkline words left`);
  }
  const motion = read("app/components/home/playground/MotionPlayground.tsx");
  assert.match(motion, /from "@krizaka\/ui\/engine-flow"/);
  assert.match(motion, /FLOW_LAYOUTS/);
  assert.match(motion, /FLOW_MODES/);
  assert.match(motion, /calm=\{calm\}/, "the home's preview is EngineFlow's calm level, not a still frame");
  assert.doesNotMatch(
    motion,
    /particles=\{still|breathe=\{still/,
    "no still override: the photons and the breath run at the calm rate",
  );
  for (const lang of ["en", "fr"]) {
    const s = messages(lang).site.home.stack;
    for (const k of ["ui", "motion", "java"]) assert.ok(s[k], `${lang}: stack.${k}`);
    assert.deepEqual(Object.keys(s.motion.layouts), ["radial", "top-to-bottom", "left-to-right"]);
    assert.deepEqual(Object.keys(s.motion.modes), ["in", "out", "both"]);
  }
});

// 2026-10-22 (Oussama): /open-source and /story show the stack as four full cards (UI, Motion, Java, TS), each with
// something to try or to copy; Java's dependency and TS's install command have a copy button. The home no longer shows the
// libraries (2026-10-26): /open-source is their one place.
test("the full stack cards: one component on /open-source and /story, with Java and TS to copy", () => {
  const stack = "app/components/home/OpenStack.tsx";
  assert.ok(exportedNames(stack).includes("StackTiles"));
  assert.ok(hasCode(stack, "npmPackagesFrom(ts.repoUrl)"), "TS's packages read at build, never typed");
  assert.ok(
    jsx(stack).some((e) => e.attrs.code === "{install}" && "copyLabel" in e.attrs),
    "the TS install command can be copied",
  );
  assert.ok(
    jsx(stack).some((e) => e.attrs.file === "pom.xml" && "copyLabel" in e.attrs),
    "the Java dependency can be copied",
  );
  assert.ok(
    importsOf(stack).some((i) => i.sideEffect && i.from === "./stack-tiles.css"),
    "the tiles carry their own styles to every page",
  );
  const ids = identifiers(stack);
  assert.ok(!ids.has("LinkCard") && !ids.has("StackCards"));
  for (const page of ["app/[locale]/story/page.tsx"]) assert.ok(hasCode(page, "<StackTiles locale={locale} />"), page);
  assert.ok(
    jsx(stack).some(
      (e) => e.tag === "CardGrid" && e.attrs.as === "ul" && e.attrs.min === "{420}" && e.attrs.columns === "{2}",
    ),
    "the grid is @krizaka/ui's CardGrid: the tiles of a row share one height",
  );
  assert.equal(
    cssDecls("app/components/home/stack-tiles.css", ".kz-build-try").flex,
    "1 1 auto",
    "the example grows to fill its card",
  );
  for (const lang of ["en", "fr"]) assert.ok(messages(lang).site.home.stack.ts.line, `${lang}: stack.ts.line`);
});

// The Motion card's host is the stack data's (lab.krizaka.com), never typed in a component.
test("the stack cards: the Motion host from the data, no playground control on a calm flow", () => {
  const stack = "app/components/home/OpenStack.tsx";
  const motion = "app/components/home/playground/MotionPlayground.tsx";
  assert.ok(
    jsx(stack).some((e) => e.tag === "MotionPlayground" && "w" in e.attrs),
    "the full card keeps the playground's settings",
  );
  assert.ok(hasCode(stack, "meta={hostOf(motion.url)}"), "the full card's host is hostOf of the data's url");
  assert.ok(hasCode(stack, "href={stackActionUrl(motion)}"), "the action opens the lab's scene");
  const typed = strings(stack).join("\n");
  assert.doesNotMatch(typed, /github\.io|lab\.krizaka\.com/, "no host typed in the component");
  assert.ok(!calls(stack).some((c) => c.endsWith(".replace")), "no host rewritten in the component");
  assert.match(constString("lib/stack.ts", "LAB_SITE") ?? "", /^https:\/\/[a-z0-9.-]+$/, "one value in the data");
  const lab = records("lib/stack.ts", "STACK").find((p) => p.actionPath === "/sovkora");
  assert.equal(lab?.url, "LAB_SITE", "the lab's scene derives from the site");
  assert.ok(hasCode(motion, "hint={calm ? undefined : w.hint}"), "a calm flow has no instruction to pick anything");
});
