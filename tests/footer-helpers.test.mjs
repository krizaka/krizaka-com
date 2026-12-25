import { test } from "node:test";
import assert from "node:assert/strict";
import { localized } from "../lib/nav.ts";

test("localized puts the locale before an internal path, keeps an absolute address", () => {
  assert.equal(localized("/story", "fr"), "/fr/story");
  assert.equal(localized("/", "en"), "/en");
  assert.equal(localized("/#products", "fr"), "/fr#products", "an anchor of the home lands without a redirect");
  assert.equal(localized("https://ui.krizaka.com", "fr"), "https://ui.krizaka.com");
  assert.equal(localized("mailto:hello@example.com", "en"), "mailto:hello@example.com");
});
