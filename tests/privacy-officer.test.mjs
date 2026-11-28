import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CONTACT_KINDS } from "../lib/contact-kinds.ts";
import { contactHref, validateContact } from "../lib/contact.ts";
import { PRIVACY_OFFICER_MAILBOX, privacyOfficerAddress } from "../lib/privacy-officer.ts";

const dict = (l) => JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8"));
const msgs = (l) => dict(l).site.legal.privacy;

const LINES = {
  en: "Person in charge of the protection of personal information: the president of Technologies Krizaka Inc.",
  fr: "Responsable de la protection des renseignements personnels : le président de Technologies Krizaka Inc.",
};

test("Loi 25: the privacy page names the person in charge by role (the president), no address written, no person, no home address", () => {
  for (const l of ["en", "fr"]) {
    const s = msgs(l).sections.find((x) => x.id === "privacy-officer");
    assert.ok(s, `${l}: a privacy officer section`);
    const text = s.paragraphs.join(" ");
    assert.ok(s.paragraphs.includes(LINES[l]), `${l}: the exact role line`);
    assert.doesNotMatch(text, /@/, `${l}: no address in the text`);
    assert.doesNotMatch(text, /Sainte-Marguerite|H4C/, `${l}: no home/registered address`);
    assert.doesNotMatch(JSON.stringify(msgs(l)), /fondateur|founder/i, `${l}: the role is the president, not a person`);
  }
});

test("Loi 25: the address is assembled from parts, only by the reveal", () => {
  assert.equal(PRIVACY_OFFICER_MAILBOX, "confidentialite");
  assert.equal(privacyOfficerAddress(), "confidentialite@krizaka.com");
  for (const l of ["en", "fr"]) {
    const o = msgs(l).officer;
    for (const k of ["reveal", "revealed", "form"]) assert.ok(o[k], `${l}: officer.${k}`);
  }
});

test("Loi 25: without JavaScript the line links the contact form with the privacy kind", () => {
  assert.ok(CONTACT_KINDS.includes("privacy"));
  assert.equal(contactHref("privacy", "privacy"), "/contact?topic=privacy&source=privacy");
  const sent = validateContact({
    name: "Ada Lovelace",
    email: "ada@example.com",
    kind: "privacy",
    message: "Please delete my data.",
    locale: "en",
  });
  assert.equal(sent.ok, true);
  for (const l of ["en", "fr"]) {
    const c = dict(l).site.contactForm;
    for (const k of ["topics", "topicHints", "placeholders"]) {
      assert.ok(c[k].privacy, `${l}: ${k}.privacy`);
    }
  }
});

test("Loi 25: the legal pages' date follows the change", () => {
  assert.match(dict("en").site.legal.updated, /November 5, 2026/);
  assert.match(dict("fr").site.legal.updated, /5 novembre 2026/);
});
