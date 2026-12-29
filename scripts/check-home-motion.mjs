#!/usr/bin/env node
/* Each section of the home below the first screen appears once, softly; without the script or under reduced motion everything shows
   at once; nothing moves while the page loads. In a real browser, on the real server, phone and desktop, in both languages:
     node scripts/check-home-motion.mjs --base http://localhost:3000
   Exits 1 with one line per problem. */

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

try {
  for (const { name, width, height } of VIEWPORTS)
    for (const path of PATHS) {
      const where = `${name} ${path}`;
      const open = async (options = {}) => {
        const context = await browser.newContext({ viewport: { width, height }, ...options });
        const page = await context.newPage();
        await page.addInitScript(() => {
          globalThis.kzShift = 0;
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) globalThis.kzShift += e.hadRecentInput ? 0 : e.value;
          }).observe({ type: "layout-shift", buffered: true });
        });
        await page.goto(base + path, { waitUntil: "load", timeout: 60_000 });
        return { context, page };
      };

      const moving = await open();
      await moving.page.waitForFunction(() => document.documentElement.dataset.motion, undefined, { timeout: 30_000 });
      await moving.page.waitForFunction((ms) => performance.now() > ms, MAX_ARRIVAL_MS);
      const arrival = await read(moving.page);
      problems.push(...firstScreenProblems(where, arrival));
      await settled(moving.page);
      problems.push(...shiftProblems(where, await moving.page.evaluate(() => globalThis.kzShift)));
      const end = await moving.page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= end; y += Math.round(height / 2)) await scrollTo(moving.page, y);
      await moving.page.waitForFunction(() => document.getAnimations().length === 0);
      const reached = await read(moving.page);
      await scrollTo(moving.page, 0);
      problems.push(...appearProblems(where, { arrival, reached, after: await read(moving.page) }));
      await moving.context.close();

      for (const [how, options] of [
        ["without the script", { javaScriptEnabled: false }],
        ["reduced motion", { reducedMotion: "reduce" }],
      ]) {
        const { context, page } = await open(options);
        await page.waitForTimeout(options.javaScriptEnabled === false ? MAX_ARRIVAL_MS : 0); // the arrival has played
        if (options.javaScriptEnabled !== false) await settled(page);
        problems.push(...wholeProblems(`${where}, ${how}`, await read(page)));
        await context.close();
      }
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
