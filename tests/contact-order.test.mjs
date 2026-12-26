import { test } from "node:test";
import assert from "node:assert/strict";
import { org } from "@krizaka/org";
import { CONTACT_PRODUCTS } from "../lib/contact-kinds.ts";

/* One order everywhere, the org's (krizaka-internal#2714, #2814): Sovkora, Verikora, Folioviv, Kridoc, then the blocks. Krizaka
   Agents is no product one can get: it is not a choice. */
test("the contact form's products come in the site's order, then the building blocks", () => {
  assert.deepEqual([...CONTACT_PRODUCTS], [...org.products.map((p) => p.id), "blocks"]);
});
