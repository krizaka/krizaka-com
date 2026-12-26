import test from "node:test";
import assert from "node:assert/strict";

import { renderAt } from "./helpers/render.mjs";

const { CONTACT_KINDS, contactHref, validateContact } = await import("@/lib/contact");
const { presetFromQuery } = await import("@/lib/contact-products");

// One form for every message, three kinds (krizaka-internal#8106). Support and the demo request left the form, and every address
// already written keeps working: our products, our sent mail and the campaign carry them.
const LOCALES = ["fr", "en"];
const FORM = "app/components/ContactForm.tsx";
const base = { name: "Ada Lovelace", email: "ada@example.com", message: "Hello there, a real message." };

/** What the form shows at an address: the kind chosen and the product selected. */
async function opened(address) {
  const html = await renderAt(FORM, address);
  const radios = [...html.matchAll(/<button\b[^>]*role="radio"[^>]*>/g)].map(([tag]) => ({
    kind: /\bvalue="([^"]*)"/.exec(tag)[1],
    checked: tag.includes('aria-checked="true"'),
  }));
  const select = /<select\b[^>]*name="product"[\s\S]*?<\/select>/.exec(html)[0];
  const option = /<option\b(?=[^>]*\bselected)[^>]*value="([^"]*)"/.exec(select);
  return {
    kinds: radios.map((radio) => radio.kind),
    kind: radios.filter((radio) => radio.checked).map((radio) => radio.kind),
    product: option?.[1] ?? "",
  };
}

test("the form has three kinds, business first", async () => {
  assert.deepEqual([...CONTACT_KINDS], ["business", "privacy", "other"]);
  for (const locale of LOCALES)
    assert.deepEqual(
      await opened(`/${locale}/contact`),
      { kinds: ["business", "privacy", "other"], kind: ["business"], product: "" },
      `${locale}: business is chosen on arrival`,
    );
});

test("an old support or demo link opens the form with its product", async () => {
  for (const topic of ["support", "demo"])
    for (const locale of LOCALES) {
      const { kind, product } = await opened(`/${locale}/contact?topic=${topic}&product=verikora&source=verikora-com`);
      assert.deepEqual([kind, product], [["other"], "verikora"], `${locale}: ${topic}`);
    }
  assert.deepEqual(presetFromQuery({ topic: "support", product: null, source: "folioviv-com" }), {
    kind: "other",
    product: "folioviv",
  });
  assert.equal(
    contactHref("privacy", "privacy"),
    "/contact?topic=privacy&source=privacy",
    "a new link names a new kind",
  );
});

test("the campaign's address opens the form on Verikora", async () => {
  for (const locale of LOCALES) {
    const { kind, product } = await opened(`/${locale}/contact?source=volee`);
    assert.deepEqual([kind, product], [["other"], "verikora"], locale);
  }
  const sent = validateContact({ ...base, kind: "other", product: "verikora", source: "volee" });
  assert.equal(sent.ok, true, "nobody is asked who they are");
  assert.ok(!("segment" in sent.value));
});

test("the server accepts the kinds of an old page", () => {
  for (const old of ["support", "demo"])
    for (const body of [{ kind: old }, { topic: old }]) {
      const sent = validateContact({ ...base, ...body, product: "verikora", segment: "tenant", source: "volee" });
      assert.deepEqual(sent.ok === true && [sent.value.kind, sent.value.product], ["other", "verikora"], old);
    }
  for (const kind of ["sales", "toString", "", null, 3])
    assert.deepEqual(validateContact({ ...base, kind }), { ok: false, field: "kind" }, `${kind}: refused`);
});

// Krizaka Agents was a choice until the redesign (its site still links it): it is a method, not a product one can get.
test("a link or an old page that names Krizaka Agents still works, and the form does not offer it", async () => {
  const link = contactHref("agents", "other") + "&product=agents";
  for (const locale of LOCALES) {
    const { kind, product } = await opened(`/${locale}${link}`);
    assert.deepEqual([kind, product], [["other"], ""], locale);
    assert.doesNotMatch(await renderAt(FORM, `/${locale}/contact`), /Krizaka Agents/, locale);
  }
  const sent = validateContact({ ...base, kind: "other", product: "agents", source: "agents" });
  assert.deepEqual(sent.ok === true && [sent.value.product, sent.value.source], [null, "agents"]);
  assert.deepEqual(validateContact({ ...base, kind: "other", product: "nothing" }), { ok: false, field: "product" });
});
