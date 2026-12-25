import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// www.krizaka.com keeps the discipline of the Cahier (krizaka-ui ADR-004, #417): the site's own styles are free of the template
// tells (caps, tracking, blur, glow, washes, pills on the chrome), and no section of the home wears an eyebrow.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("no section of the home carries an eyebrow", () => {
  assert.doesNotMatch(read("app/[locale]/page.tsx"), /eyebrow=/);
});

test("the site's own styles carry no template tell", () => {
  const files = [
    "app/globals.css",
    "app/[locale]/page.tsx",
    "app/components/PageParts.tsx",
    "app/[locale]/story/story.css",
    "app/[locale]/docs/open-source.css",
    "app/[locale]/contact/ContactClient.tsx",
    "app/components/ProductStatus.tsx",
  ];
  for (const f of files) {
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(
      src,
      /text-transform:\s*uppercase|textTransform: "uppercase"|["'\s]uppercase["'\s]/,
      `${f}: uppercase`,
    );
    assert.doesNotMatch(
      src,
      /letter-spacing:\s*\.?0?\.[1-9]\d*em|tracking-(wide|wider|widest|\[0\.)/,
      `${f}: tracked caps`,
    );
    assert.doesNotMatch(
      src,
      /blur\(|backdropFilter|backdrop-blur|radial-gradient|drop-shadow\(/,
      `${f}: a blur or a glow`,
    );
    assert.doesNotMatch(src, /border-radius:\s*(1[0-9]|[2-9][0-9]|999)px|rounded-full/, `${f}: a round card or a pill`);
  }
  assert.doesNotMatch(
    read("app/globals.css"),
    /bp-glide \{ background: linear-gradient/,
    "the brand wash between sections",
  );
});
