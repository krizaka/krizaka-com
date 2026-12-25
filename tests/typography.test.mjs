import assert from "node:assert/strict";
import { test } from "node:test";

import "./helpers/render.mjs";

const { typeset, typo } = await import("@/lib/typography.ts");
const NBSP = "\u00A0";

test("a French line gets its apostrophes and its no-break spaces", () => {
  assert.equal(
    typo("L'adresse d'origine : est-ce « ici » ? Oui ; non !", "fr"),
    `L’adresse d’origine${NBSP}: est-ce «${NBSP}ici${NBSP}»${NBSP}? Oui${NBSP}; non${NBSP}!`,
  );
});

test("an English line gets its apostrophes, the possessives too, and keeps its spaces", () => {
  assert.equal(typo("The products' state: it's {bird}'s rule", "en"), "The products’ state: it’s {bird}’s rule");
  assert.equal(typo("a : b", "en"), "a : b");
});

test("an address keeps its colon and its slashes", () => {
  for (const text of ["https://www.krizaka.com/fr?a=1", "9:30", "npx krizaka add button", "{count} : {name}"])
    assert.equal(typo(text, "en"), text);
  assert.equal(typo("https://www.krizaka.com/fr?a=1 à 9:30", "fr"), "https://www.krizaka.com/fr?a=1 à 9:30");
});

test("the catalogue is typeset when it is read, the message files keep plain characters", async () => {
  assert.deepEqual(typeset({ a: ["l'eau", 2, null], b: { c: "Oui !" } }, "fr"), {
    a: ["l’eau", 2, null],
    b: { c: `Oui${NBSP}!` },
  });
  const { getDictionary } = await import("@/lib/i18n.ts");
  assert.doesNotMatch(JSON.stringify(getDictionary("fr")), /\p{L}'\p{L}| [:;?!»]|« /u);
  assert.equal(getDictionary("fr"), getDictionary("fr"), "read once per language");
});
