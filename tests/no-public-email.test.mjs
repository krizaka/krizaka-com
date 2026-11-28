// The founder's rule (2026-11-06): no Krizaka e-mail address on any public page. « Contact » is the contact form, which carries the
// kind (support, business, privacy, other) and the product. No exception: the privacy officer's address (Quebec Law 25) is
// revealed by a reader's click, never written in the HTML (tests/privacy-officer.test.mjs, tests/build-no-address.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const ADDRESS = /[A-Za-z0-9._+-]+@(?:[a-z0-9-]+\.)*(?:krizaka|verikora|folioviv|sovkora|kridoc)\.com/g;

test("the messages show no address", () => {
  for (const l of ["en", "fr"]) {
    const found = read(`messages/${l}.json`).match(ADDRESS) ?? [];
    assert.deepEqual(found, [], l);
  }
});

test("the machine-read surfaces show no address: llms files, JSON-LD", () => {
  for (const f of ["content/llms.txt", "content/llms-full.txt"]) assert.deepEqual(read(f).match(ADDRESS) ?? [], [], f);
  const ld = read("lib/structured-data.ts");
  assert.doesNotMatch(ld, /\bemail:/, "the Organization node carries no e-mail");
  assert.deepEqual(ld.match(ADDRESS) ?? [], []);
});

test("the site keeps no contact address constant and no page links a mailto:", () => {
  assert.doesNotMatch(read("lib/site.ts"), /CONTACT_EMAIL/);
  for (const f of ["app/components/SiteFooter.tsx", "app/components/SiteBar.tsx", "app/components/ContactForm.tsx"])
    assert.doesNotMatch(read(f), /mailto:/, f);
});
