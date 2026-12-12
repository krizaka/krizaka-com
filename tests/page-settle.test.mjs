import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutIsStill, mediaChosen, STILL_FRAMES } from "../scripts/page-settle.mjs";

// The browser checks of the rendered site waited with fixed sleeps (waitForTimeout 400 to 2500 ms): too short on a slow
// runner, wasted on a fast one, and refused by sonarjs/no-fixed-wait-in-tests (krizaka-internal#6554). They now wait on
// what they need: the fonts loaded and the layout still, and every video past its source selection.

/** A fake window whose layout the test moves between frames. */
function fakeWindow({ fonts = "loaded", width = 1280, height = 4000, scrollY = 0 } = {}) {
  const box = { scrollWidth: width, scrollHeight: height };
  return { document: { documentElement: box, fonts: { status: fonts } }, scrollX: 0, scrollY, box };
}

/** Calls the predicate once per simulated frame and returns the frame (1-based) it first answered true, or 0. */
function firstTrue(win, frames, upTo) {
  for (let frame = 1; frame <= upTo; frame++) {
    if (layoutIsStill(frames, win)) return frame;
  }
  return 0;
}

test("a still page with its fonts loaded is settled once the layout read the same over the run of frames", () => {
  const win = fakeWindow();
  assert.equal(firstTrue(win, 3, 10), 4);
});

test("a layout that moves starts the run again", () => {
  const win = fakeWindow();
  assert.equal(layoutIsStill(3, win), false);
  assert.equal(layoutIsStill(3, win), false);
  win.box.scrollHeight = 4200; // a lazy block mounted
  assert.equal(layoutIsStill(3, win), false);
  win.scrollY = 600; // a smooth scroll still running
  assert.equal(firstTrue(win, 3, 10), 4);
});

test("a page whose fonts still load is never settled, however still", () => {
  const win = fakeWindow({ fonts: "loading" });
  assert.equal(firstTrue(win, 3, 20), 0);
  win.document.fonts.status = "loaded";
  assert.equal(layoutIsStill(3, win), true);
});

test("the run is long enough to see a layout shift and short enough for every page × width × theme", () => {
  assert.ok(STILL_FRAMES >= 10 && STILL_FRAMES <= 30, `${STILL_FRAMES} frames`);
});

test("every video past its source selection is chosen; one still empty is not; no video at all is", () => {
  const doc = (...states) => ({ querySelectorAll: () => states.map((networkState) => ({ networkState })) });
  assert.equal(mediaChosen(doc()), true);
  assert.equal(mediaChosen(doc(1, 2, 3)), true); // idle, loading, no source: each ran its selection
  assert.equal(mediaChosen(doc(1, 0)), false); // NETWORK_EMPTY: not yet
});
