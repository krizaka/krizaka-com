#!/usr/bin/env node
/* Each section of the home below the first screen appears once, softly; without the script or under reduced motion everything shows
   at once; nothing moves while the page loads. In a real browser, on the real server, phone and desktop, in both languages:
     node scripts/check-home-motion.mjs --base http://localhost:3000
   Exits 1 with one line per problem. */

import { setTimeout as pause } from "node:timers/promises";

import {
  appearProblems,
  firstScreenProblems,
  MAX_ARRIVAL_MS,
  PATHS,
  shiftProblems,
  VIEWPORTS,
  wholeProblems,
} from "./home-motion-lib.mjs";
import { settled } from "./page-settle.mjs";

const i = process.argv.indexOf("--base");
const base = (i > 0 ? process.argv[i + 1] : "http://localhost:3000").replace(/\/$/, "");

const { chromium } = await import("playwright");
const browser = await chromium.launch();
const problems = [];

/** Every section of the page: whether it is on the screen, the lowest opacity of what it holds, and whether something still plays. */
const read = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("main section, main > header")].map((section) => {
      const { top, bottom } = section.getBoundingClientRect();
      const parts = [section, ...section.querySelectorAll("*")].filter((el) => {
        const box = el.getBoundingClientRect();
        return bottom > innerHeight && top < innerHeight ? box.top < innerHeight : true; // cut by the fold: what is above it
      });
      return {
        id: section.getAttribute("aria-labelledby") ?? (section.className || section.tagName.toLowerCase()),
        onScreen: top < innerHeight && bottom > 0,
        opacity: Math.min(...parts.map((el) => Number(getComputedStyle(el).opacity))),
        animated: parts.some((el) => el.getAnimations().length > 0),
      };
    }),
  );
const scrollTo = async (page, top) => {
  await page.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), top);
  await settled(page); // the observer has spoken
};

/** The sum of the page's layout shifts, kept on the page from its first paint. */
const countShifts = () => {
  globalThis.kzShift = 0;
  const add = (list) => {
    for (const e of list.getEntries()) {
      globalThis.kzShift += e.hadRecentInput ? 0 : e.value;
    }
  };
  new PerformanceObserver(add).observe({ type: "layout-shift", buffered: true });
};
const opener =
  ({ width, height }, path) =>
  async (options = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, ...options });
    const page = await context.newPage();
    await page.addInitScript(countShifts);
    await page.goto(base + path, { waitUntil: "load", timeout: 60_000 });
    return { context, page };
  };
/** The arrival has played: the page is older than the longest one. Asked from here: without the script the page cannot poll. */
const arrived = async (page) => {
  while ((await page.evaluate(() => performance.now())) < MAX_ARRIVAL_MS) {
    await pause(100);
  }
};

/** With the script and motion: the first screen arrives, nothing shifts, each section appears once on the way down and stays. */
async function moving(where, height, open) {
  const { context, page } = await open();
  await page.waitForFunction(() => document.documentElement.dataset.motion, undefined, { timeout: 30_000 });
  await arrived(page);
  const arrival = await read(page);
  problems.push(...firstScreenProblems(where, arrival));
  await settled(page);
  problems.push(...shiftProblems(where, await page.evaluate(() => globalThis.kzShift)));
  const end = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= end; y += Math.round(height / 2)) {
    await scrollTo(page, y);
  }
  await page.waitForFunction(() => document.getAnimations().length === 0);
  const reached = await read(page);
  await scrollTo(page, 0);
  problems.push(...appearProblems(where, { arrival, reached, after: await read(page) }));
  await context.close();
}

/** Without the script, then under reduced motion: everything shows. */
async function whole(where, open) {
  const bare = await open({ javaScriptEnabled: false });
  await arrived(bare.page);
  problems.push(...wholeProblems(`${where}, without the script`, await read(bare.page)));
  await bare.context.close();
  const still = await open({ reducedMotion: "reduce" });
  await settled(still.page);
  problems.push(...wholeProblems(`${where}, reduced motion`, await read(still.page)));
  await still.context.close();
}

const cases = VIEWPORTS.flatMap((viewport) => PATHS.map((path) => ({ viewport, path })));
try {
  for (const { viewport, path } of cases) {
    const where = `${viewport.name} ${path}`;
    const open = opener(viewport, path);
    await moving(where, viewport.height, open);
    await whole(where, open);
  }
} finally {
  await browser.close();
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(
  "check-home-motion: each section appears once, the first screen is whole within 3 s, everything shows without the script or motion",
);
