import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { linksOf, renderAt } from "./helpers/render.mjs";
import { cssDecls, hasJsx, jsxAll, read, strings } from "./helpers/source.mjs";

// The site wears the product register of @krizaka/ui (krizaka-internal#8101): one frame, drawn once by the locale layout.
const LAYOUT = "app/[locale]/layout.tsx";
const PAPER = { light: "#fbfbfa", dark: "#111318" };
const messages = (locale) => JSON.parse(read(`messages/${locale}.json`));
const sources = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });

test("every page wears the product register", () => {
  const [html] = jsxAll(LAYOUT, "html");
  assert.equal(html.attrs["data-surface"], "product");
  assert.doesNotMatch(html.attrs.className, /\bdark\b|\blight\b|brand-/, "no theme class, no brand class on <html>");
  for (const file of ["app", "lib"].flatMap(sources))
    assert.doesNotMatch(read(file), /<(html|body)\b[^>]*\bbrand-[a-z]+/, `${file}: a brand root`);
});

test("the theme follows the system", () => {
  assert.ok(hasJsx(LAYOUT, "ThemeScript", { defaultMode: "system" }), "before the first paint");
  assert.ok(hasJsx(LAYOUT, "ThemeProvider", { defaultMode: "system" }), "and after it");
  // The browser's own frame: one colour per theme of the system, the paper of the product register.
  const frame = read("app/components/SiteTheme.tsx");
  const css = read("node_modules/@krizaka/ui/dist/blocks.css");
  assert.match(css, new RegExp(`--kz-surface-0:\\s*light-dark\\(${PAPER.light},\\s*${PAPER.dark}\\)`));
  for (const [theme, color] of Object.entries(PAPER))
    assert.match(frame, new RegExp(`scheme: "${theme}", color: "${color}"`), theme);
  assert.ok(hasJsx(LAYOUT, "ThemeColor"), "the button moves the browser's frame too");
});

test("the browser's frame follows the system, then the reader's choice", async () => {
  const { mediaOf } = await import("@/app/components/SiteTheme");
  assert.equal(mediaOf("light", "system"), "(prefers-color-scheme: light)");
  assert.equal(mediaOf("dark", "system"), "(prefers-color-scheme: dark)");
  assert.deepEqual([mediaOf("light", "dark"), mediaOf("dark", "dark")], ["not all", "all"]);
  assert.deepEqual([mediaOf("light", "light"), mediaOf("dark", "light")], ["all", "not all"]);
});

test("the two faces are the ones of the register", () => {
  const files = strings(LAYOUT)
    .filter((s) => s.endsWith(".woff2"))
    .map((s) => s.split("/").at(-1));
  assert.deepEqual(files.sort(), ["atkinson-hyperlegible-next-latin-wght.woff2", "plus-jakarta-sans-latin-wght.woff2"]);
  const root = cssDecls("app/globals.css", ":root");
  assert.match(root["--kz-font-product-display"], /^var\(--font-kz-display\), "Plus Jakarta Sans"/);
  assert.match(root["--kz-font-sans"], /^var\(--font-kz-text\), "Atkinson Hyperlegible Next"/);
  // The register gives the titles and the system's monospace their face: this site sets neither.
  assert.deepEqual([root["--kz-font-display"], root["--kz-font-mono"]], [undefined, undefined]);
  for (const file of sources("app")) assert.doesNotMatch(read(file), /next\/font\/google/, file);
});

test("the skip link leads to the content", async () => {
  // The layout's body: the bar (whose first link is the skip link), the page in its wrapper, the footer.
  const layout = read(LAYOUT);
  const order = ["<SiteBar />", '<div id="contenu"', "{children}", "<SiteFooter />"].map((part) =>
    layout.indexOf(part),
  );
  assert.ok(order.every((at) => at > 0));
  assert.deepEqual(
    order,
    order.toSorted((a, b) => a - b),
  );
  for (const locale of ["fr", "en"]) {
    const [first] = linksOf(await renderAt("app/components/SiteBar.tsx", `/${locale}`));
    assert.equal(first.href, "#contenu", locale);
    assert.equal(first.text, messages(locale).site.menu.skip, locale);
  }
});

test("the layout draws the bar once, no page draws its own", () => {
  assert.equal(jsxAll(LAYOUT, "SiteBar").length, 1);
  for (const file of sources("app").filter((f) => f !== LAYOUT)) assert.ok(!hasJsx(file, "SiteBar"), file);
  for (const gone of ["MobilePanel", "LanguageSwitch", "SearchCommand", "DocsCrumb"])
    assert.ok(!existsSync(`app/components/${gone}.tsx`), `${gone} came back`);
});

test("the web manifest is the company's", async () => {
  const { default: manifest } = await import("@/app/manifest.ts");
  const { name, short_name, description, start_url } = manifest();
  assert.deepEqual([name, short_name, start_url], ["Krizaka", "Krizaka", "/"]);
  assert.equal(description, messages("en").site.manifest.description);
  assert.doesNotMatch(`${name} ${short_name} ${description}`, /Sovkora|Verikora|Folioviv|Kridoc/);
});
