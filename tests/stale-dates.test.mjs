import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* krizaka-internal#7628: a message promised « ships in November » and « set for November 8, 2026 » after that date had
   passed. A promise is a phrase that looks ahead, followed by a month: when that month is behind us, the page is false. */
const read = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const MONTHS = {
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
  fr: [
    "janvier",
    "février",
    "mars",
    "avril",
    "mai",
    "juin",
    "juillet",
    "août",
    "septembre",
    "octobre",
    "novembre",
    "décembre",
  ],
};
const PROMISES = {
  en: ["ships in ", "is set for ", "will ship in ", "expected in ", "planned for "],
  fr: ["sort en ", "est prévue le ", "est prévue en ", "sortira en ", "prévu en "],
};

function leaves(node, out = []) {
  if (typeof node === "string") {
    out.push(node);
  } else if (node && typeof node === "object") {
    for (const v of Object.values(node)) {
      leaves(v, out);
    }
  }
  return out;
}

/** The promised months, as [year, month index], that a text names right after a forward-looking phrase. */
export function promisedMonths(text, lang, thisYear) {
  const found = [];
  for (const phrase of PROMISES[lang]) {
    for (let at = text.indexOf(phrase); at >= 0; at = text.indexOf(phrase, at + 1)) {
      const rest = text.slice(at + phrase.length);
      const tail = rest.replace(/^\d{1,2}\s+/, "");
      const month = MONTHS[lang].findIndex((m) => tail.toLowerCase().startsWith(m.toLowerCase()));
      if (month < 0) {
        continue;
      }
      const year = rest.match(/20\d\d/)?.[0];
      found.push([year ? Number(year) : thisYear, month, text.slice(at, at + 60)]);
    }
  }
  return found;
}

test("no promised date is past", () => {
  const now = new Date();
  for (const lang of ["en", "fr"]) {
    for (const text of leaves(read(`messages/${lang}.json`))) {
      for (const [year, month, quote] of promisedMonths(text, lang, now.getFullYear())) {
        const monthEnd = new Date(year, month + 1, 1);
        assert.ok(monthEnd > now, `${lang}: « ${quote} » promises a date already past`);
      }
    }
  }
});

test("the scanner reads a promise and ignores a plain mention", () => {
  assert.equal(promisedMonths("0.2.0 ships in November.", "en", 2026).length, 1);
  assert.equal(promisedMonths("is set for November 8, 2026.", "en", 2026)[0][0], 2026);
  assert.equal(promisedMonths("Last updated: November 5, 2026", "en", 2026).length, 0);
  assert.equal(promisedMonths("la 0.2.0 sort en novembre.", "fr", 2026).length, 1);
});
