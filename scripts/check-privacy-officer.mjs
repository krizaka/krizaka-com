#!/usr/bin/env node
/* The privacy officer's address (Quebec Law 25) is not harvestable (krizaka-internal#5222), in a real browser on the real server:
   - the HTML the server sends holds no Krizaka address;
   - a reader reveals it with the keyboard (Tab to the button, Enter), in dark and light, en and fr;
   - with JavaScript off, the line links the contact form with the privacy kind.
     node scripts/check-privacy-officer.mjs --base http://localhost:3000 */
import { baseFromArgv, report, visitPages } from "./site-pages.mjs";

const DOMAIN_MARK = "@krizaka.com";
const EXPECTED = "confidentialite@krizaka.com";
const PATHS = ["/fr/privacy", "/en/privacy"];
const base = baseFromArgv();

async function revealProblems(page, c) {
  const label = `${c.path} ${c.theme}`;
  const problems = [];
  if ((await page.content()).includes(DOMAIN_MARK)) {
    problems.push(`${label}: an address is in the DOM before the click`);
  }
  const button = page.getByRole("button", { name: /Show the address|Afficher l’adresse/ });
  await button.waitFor();
  for (let i = 0; i < 40 && !(await button.evaluate((b) => b === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  if (!(await button.evaluate((b) => b === document.activeElement))) {
    problems.push(`${label}: the reveal button is not reachable by Tab`);
  }
  await page.keyboard.press("Enter");
  const link = page.getByRole("link", { name: EXPECTED });
  await link.waitFor({ timeout: 5000 }).catch(() => problems.push(`${label}: no address after Enter`));
  if ((await link.count()) === 1 && !(await link.evaluate((a) => a === document.activeElement))) {
    problems.push(`${label}: the focus is lost after the reveal`);
  }
  return problems;
}

async function noScriptProblems(browser, path) {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const res = await page.goto(base + path, { waitUntil: "load" });
  const html = await res.text();
  const problems = [];
  if (html.includes(DOMAIN_MARK)) {
    problems.push(`${path}: the HTML holds an address`);
  }
  const href = await page
    .locator("noscript a, a[href*='topic=privacy']")
    .first()
    .getAttribute("href")
    .catch(() => null);
  if (!href?.includes("/contact?topic=privacy")) {
    problems.push(`${path} without JavaScript: no link to the contact form (privacy kind)`);
  }
  await context.close();
  return problems;
}

const problems = await visitPages(
  base,
  PATHS.flatMap((path) => ["dark", "light"].map((theme) => ({ path, theme, width: 1024 }))),
  revealProblems,
);
const { chromium } = await import("playwright");
const browser = await chromium.launch();
try {
  for (const path of PATHS) {
    problems.push(...(await noScriptProblems(browser, path)));
  }
} finally {
  await browser.close();
}
report(
  problems,
  "the privacy officer's address is revealed by a click (keyboard, dark and light, en and fr); no address in the HTML; the form without JavaScript",
);
