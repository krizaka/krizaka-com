/* Arriving on a page from the footer (pure judgement, tested in tests/check-arrival.test.mjs; the browser part is
   scripts/check-arrival.mjs). A visitor who clicks a footer link must land at the top of the page, see its heading, have
   the screen reader moved to it, and see the footer link of that page marked as the current one. The browser's own frame
   (`theme-color`) keeps the theme the reader chose. */

export const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "phone", width: 390, height: 844 },
];

/** The pages whose footer is read: exactly one contentinfo landmark each (never a page's own closing footer under the layout's). */
export const PAGES = [
  "/en",
  "/fr",
  "/en/about",
  "/fr/about",
  "/en/changelog",
  "/en/contact",
  "/en/privacy",
  "/en/terms",
];

/** A link to an anchor of a page (`/en#products`) lands on that section, not at the top. */
export const isAnchor = (href) => href.includes("#");

/** Longest wait for the new page's heading to take the focus: Next.js 16.5 shows the page about 0.3 s after its address
    (krizaka-internal#8904); a focus that comes later than this is a failure. */
export const HEADING_FOCUS_TIMEOUT_MS = 1000;

/** Runs in the page: true once the focus is on a main heading. */
export const headingHasFocus = (_arg, win = globalThis) => win.document.activeElement?.tagName === "H1";

/** Waits for the heading to take the focus. Running out of time is no error here: `arrivalProblems` then says where the
    focus is. Any other error is thrown. */
export async function headingFocus(page) {
  try {
    await page.waitForFunction(headingHasFocus, undefined, { polling: "raf", timeout: HEADING_FOCUS_TIMEOUT_MS });
  } catch (e) {
    if (e.name !== "TimeoutError") throw e;
  }
}

/** The lines of what is wrong with one arrival: `r` is what the browser read after the click (see check-arrival.mjs). */
export function arrivalProblems(c, r) {
  const where = `${c.vp} ${c.from} → footer « ${c.label} » (${c.href})`;
  const out = [];
  if (r.error) return [`${where}: ${r.error}`];
  if (isAnchor(c.href)) {
    if (!r.targetInView)
      out.push(`${where}: the section #${c.href.split("#")[1]} is not in view (scrollY ${r.scrollY})`);
    return out;
  }
  if (r.scrollY > 2) out.push(`${where}: lands at scrollY ${r.scrollY}, not at the top`);
  if (!r.h1Visible) {
    const seen = r.h1 ? ` (« ${r.h1} »)` : "";
    out.push(`${where}: the page's h1 is not in view${seen}`);
  }
  if (!r.h1Focused) out.push(`${where}: focus is not on the h1 (it is on ${r.focus})`);
  if (r.h1Outline && r.h1Outline !== "none") {
    out.push(
      `${where}: the focused h1 wears a ring (outline-style ${r.h1Outline}): « le cadre », a ring is for a control`,
    );
  }
  if (r.frame !== r.paper) {
    out.push(
      `${where}: the browser's frame is ${r.frame}, the page is ${r.paper}: theme-color lost the reader's choice`,
    );
  }
  if (r.hasFooterLink && r.current !== "page")
    out.push(`${where}: the footer link is not aria-current="page" on its own page`);
  return out;
}

/** One page, one footer landmark. */
export function footerProblems(path, counts) {
  const out = [];
  if (counts.contentinfo !== 1) out.push(`${path}: ${counts.contentinfo} contentinfo landmarks, expected 1`);
  if (counts.footer !== 1) out.push(`${path}: ${counts.footer} <footer> elements, expected 1`);
  return out;
}
