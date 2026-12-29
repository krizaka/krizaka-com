import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderAt } from "./helpers/render.mjs";
import {
  appearProblems,
  firstScreenProblems,
  shiftProblems,
  VIEWPORTS,
  wholeProblems,
} from "../scripts/home-motion-lib.mjs";

// ADR UI-013, krizaka-internal#8566: the home's sections appear softly, once. The page is read by scripts/check-home-motion.mjs in a
// real browser on the container; its rules and what the page asks of the library are held here.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const PAGE = read("app/[locale]/page.tsx");
const section = (id, over = {}) => ({ id, onScreen: false, opacity: 1, animated: false, ...over });
/** What a function of the page draws. */
const partOf = (name) => PAGE.split(`function ${name}(`)[1].split("\n}\n")[0];

test("each section below the first screen appears once", () => {
  for (const name of ["Libraries", "Services", "Closing"]) assert.match(partOf(name), /reveal="section"/, name);
  const arrival = [section("hero", { onScreen: true }), section("contact", { opacity: 0 })];
  const shown = [section("hero"), section("contact")];
  assert.deepEqual(appearProblems("phone", { arrival, reached: shown, after: shown }), []);
  assert.match(appearProblems("phone", { arrival, reached: arrival, after: shown })[0], /never appeared: contact/);
  assert.match(
    appearProblems("phone", { arrival, reached: shown, after: arrival })[0],
    /hidden again on the way back: contact/,
  );
  assert.match(appearProblems("phone", { arrival: shown, reached: shown, after: shown })[0], /no section waits/);
  assert.deepEqual(
    VIEWPORTS.map(({ width }) => width),
    [390, 1440],
  );
  assert.match(
    read("scripts/ci-container-smoke.sh"),
    /node scripts\/check-home-motion\.mjs --base http:\/\/localhost:3000/,
  );
});

test("the first screen plays once and is whole soon after", () => {
  assert.deepEqual(
    firstScreenProblems("phone", [section("hero", { onScreen: true }), section("contact", { opacity: 0 })]),
    [],
  );
  assert.match(firstScreenProblems("phone", [section("hero", { onScreen: true, opacity: 0.4 })])[0], /whole.*: hero/);
  assert.match(firstScreenProblems("phone", [section("hero", { onScreen: true, animated: true })])[0], /whole.*: hero/);
});

test("the motion plays only for who accepts motion, and is held neither by the settling page nor off the screen", () => {
  const css = read("app/[locale]/home-motion.css")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim();
  assert.match(css, /^@media \(prefers-reduced-motion: no-preference\) \{/);
  assert.doesNotMatch(css.split("@keyframes")[0].split("\n}\n")[1] ?? "", /animation/);
  assert.match(css, /animation-play-state: running !important/);
});

test("every section is visible without the script or under reduced motion", async () => {
  // Nothing in the HTML hides a section: the library hides what is below the screen, once its script runs.
  for (const locale of ["en", "fr"])
    assert.doesNotMatch(
      await renderAt("app/[locale]/page.tsx", `/${locale}`, { params: Promise.resolve({ locale }) }),
      /data-unseen|opacity:\s*0/,
      locale,
    );
  assert.doesNotMatch(
    read("app/globals.css") + read("app/[locale]/layout.tsx"),
    /\[data-reveal[^\]]*\]\s*[,{]/,
    "the library owns the reveal",
  );
  assert.deepEqual(wholeProblems("phone", [section("contact")]), []);
  assert.match(wholeProblems("phone", [section("contact", { opacity: 0 })])[0], /not visible: contact/);
  assert.match(wholeProblems("phone", [])[0], /no section found/);
});

test("the page does not move while it loads", () => {
  assert.deepEqual(shiftProblems("phone", 0.019), []);
  assert.match(shiftProblems("phone", 0.02)[0], /moved while it loaded/);
});
