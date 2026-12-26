/* What the browser checks of the rendered site wait on before they read a page, instead of a fixed sleep
   (sonarjs/no-fixed-wait-in-tests, krizaka-internal#6554): the fonts loaded and the layout still (the document's size
   and the scroll position the same over a run of animation frames). Tested by tests/page-settle.test.mjs. */

/** Animation frames in a row with the same layout before a page counts as settled (~250 ms at 60 Hz). */
export const STILL_FRAMES = 15;

/** Longest wait for a page to settle; a page that never does fails its check with Playwright's timeout. */
const SETTLE_TIMEOUT_MS = 20_000;

/** Runs in the page once per animation frame: true once the fonts are loaded and the layout read the same `frames`
    frames in a row. Serialised by page.waitForFunction, so everything it uses is declared inside it; its count lives on
    the window (`__kzSettle`), cleared by `settled` before each wait. */
export function layoutIsStill(frames, win = globalThis) {
  const box = win.document.documentElement;
  const now = `${box.scrollWidth}x${box.scrollHeight}@${win.scrollX},${win.scrollY}`;
  const seen = win.__kzSettle ?? { last: "", count: 0 };
  seen.count = seen.last === now ? seen.count + 1 : 0;
  seen.last = now;
  win.__kzSettle = seen;
  return win.document.fonts.status === "loaded" && seen.count >= frames;
}

/** Waits until the page has settled (`layoutIsStill`), checked on every animation frame. */
export async function settled(page, { frames = STILL_FRAMES } = {}) {
  await page.evaluate(() => {
    delete globalThis.__kzSettle;
  });
  await page.waitForFunction(layoutIsStill, frames, { polling: "raf", timeout: SETTLE_TIMEOUT_MS });
}
