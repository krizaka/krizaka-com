import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTACT_PRODUCTS } from "../lib/contact-kinds.ts";
import { productOrder } from "../lib/home-sections.ts";
import { PRODUCTS } from "../lib/products.ts";

// Founder, 2026-11-06 (krizaka-internal#2714): Sovkora first, then Verikora, then Folioviv, then the rest as listed.
test("the products' order: Sovkora first, then Verikora, then Folioviv, then the rest as listed", () => {
  const listed = ["other", "kridoc", "folioviv", "verikora", "sovkora"].map((id) => ({ id }));
  assert.deepEqual(
    productOrder(listed).map((p) => p.id),
    ["sovkora", "verikora", "folioviv", "kridoc", "other"],
  );
});

/* The contact form listed Verikora, Folioviv, Sovkora, Kridoc while the footer, the docs and the changelog say
   Sovkora, Verikora, Folioviv (krizaka-internal#2814): one order everywhere, the products (Kridoc one of them since
   krizaka-internal#3559), then the blocks. Krizaka Agents is no product one can get: it is not a choice. */
test("the contact form's products come in the site's order, then the building blocks", () => {
  assert.deepEqual([...CONTACT_PRODUCTS], [...productOrder(PRODUCTS).map((p) => p.id), "blocks"]);
});
