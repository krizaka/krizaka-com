import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";

import { read } from "./helpers/source.mjs";
import { linksOf, renderAt, renderStatic, textOf } from "./helpers/render.mjs";

const { LIBRARIES } = await import("@/lib/family");
const { getDictionary } = await import("@/lib/i18n");

// The contact page (krizaka-internal#8106): one plain form, what happens next, the four libraries' issues.
const PAGE = "app/[locale]/contact/page.tsx";
const LOCALES = ["fr", "en"];
const contact = (locale) => renderAt(PAGE, `/${locale}/contact`, { params: Promise.resolve({ locale }) });
const built = (locale) => renderStatic(PAGE, `/${locale}/contact`, { params: Promise.resolve({ locale }) });
const messagesOf = (locale) => JSON.parse(read(`messages/${locale}.json`)).site;
const formOf = (html) => html.slice(html.indexOf("<form"), html.indexOf("</form>"));
const tagsOf = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map(([tag]) => tag);
const attribute = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

test("the form is on the page, not behind a button", async () => {
  for (const locale of LOCALES) {
    const html = await contact(locale);
    const form = formOf(html);
    for (const name of ["name", "email", "company", "product", "timeline", "message"])
      assert.match(form, new RegExp(`<(?:input|select|textarea)\\b[^>]*name="${name}"`), `${locale}: ${name}`);
    assert.doesNotMatch(html, /aria-expanded|<details|\shidden(?=[\s>=])/, `${locale}: nothing is folded`);
    assert.equal(html.split("<h1").length, 2, `${locale}: one title`);
  }
});

test("the static page holds the whole form, and it cannot send before its script is there", async () => {
  const words = { fr: "Ce formulaire a besoin de JavaScript", en: "This form needs JavaScript" };
  for (const locale of LOCALES) {
    const form = formOf(await built(locale));
    const [tag] = tagsOf(form, "form");
    assert.equal(attribute(tag, "method"), "post", `${locale}: nothing typed can go into an address`);
    // One disabled fieldset holds every control: the browser then sends nothing, by the button or by Enter.
    const open = form.indexOf("<fieldset disabled");
    assert.notEqual(open, -1, `${locale}: a disabled fieldset`);
    const outside = form.slice(0, open) + form.slice(form.lastIndexOf("</fieldset>"));
    assert.doesNotMatch(outside, /<(?:input|select|textarea|button)\b/, `${locale}: no control outside it`);
    const inside = form.slice(open);
    for (const name of ["name", "email", "company", "product", "timeline", "message"])
      assert.match(inside, new RegExp(`<(?:input|select|textarea)\\b[^>]*name="${name}"`), `${locale}: ${name}`);
    assert.match(inside, /<button\b[^>]*type="submit"/, `${locale}: the button`);
    const [, said] = /<noscript>(.*?)<\/noscript>/s.exec(form) ?? [];
    assert.ok(said && textOf(said).includes(words[locale]), `${locale}: a word for a page without JavaScript`);
    // Once the script is there, the form is open and says nothing of it.
    const live = formOf(await contact(locale));
    assert.doesNotMatch(live, /<fieldset disabled|<noscript/, `${locale}: the live form`);
    assert.equal(attribute(tagsOf(live, "form")[0], "method"), "post", `${locale}: the live form's safety net`);
  }
});

test("each refusal of the code says what to do", async () => {
  const { verifyRefusal, isWholeCode } = await import("@/lib/contact-refusals");
  assert.deepEqual(["", "12345", " 1234 5 ", "123456", "123 456"].map(isWholeCode), [false, false, false, true, true]);
  const short = { fr: "Saisissez les 6 chiffres du code.", en: "Enter the 6 digits of the code." };
  const lost = {
    fr: /a déjà servi.*formulaire.*renvoyez.*votre texte est gardé/,
    en: /already used.*form.*again.*your text is kept/,
  };
  for (const locale of LOCALES) {
    const { errors } = messagesOf(locale).contactForm;
    assert.equal(errors.code_short, short[locale]);
    assert.match(verifyRefusal(errors, "delivery_failed"), lost[locale], locale);
    assert.match(verifyRefusal(errors, "contact.code_invalid", 3), /3/, `${locale}: the tries left`);
    assert.equal(verifyRefusal(errors, "something new"), errors.other, locale);
  }
  assert.match(
    read("app/components/ContactForm.tsx"),
    /if \(!isWholeCode\(code\)\) \{\s+refuse\(c\.errors\.code_short\)/,
  );
});

test("a send in progress is not sent twice, and each answer asks for a new human check", () => {
  const source = read("app/components/ContactForm.tsx");
  assert.match(source, /e\.preventDefault\(\);\s+if \(status === "sending"\) \{\s+return;/);
  assert.match(source, /send\(website\)[\s\S]{0,80}\.finally\(renewCaptcha\)/);
  assert.doesNotMatch(source, /captcha_failed"/, "no answer is a special case");
});

test("the privacy line names the law of Québec alone, in both languages", () => {
  assert.match(messagesOf("fr").contactForm.privacy, /\(Loi 25\)\.$/);
  assert.match(messagesOf("en").contactForm.privacy, /\(Law 25\)\.$/);
});

test("each field has its label and its error", async () => {
  for (const locale of LOCALES) {
    const form = formOf(await contact(locale));
    const { fieldErrors } = messagesOf(locale).contactForm;
    const fields = ["input", "select", "textarea"]
      .flatMap((name) => tagsOf(form, name))
      .filter((tag) => attribute(tag, "aria-hidden") !== "true" && attribute(tag, "type") !== "radio");
    assert.equal(fields.length, 6, `${locale}: six fields`);
    const labels = tagsOf(form, "label").map((tag) => attribute(tag, "for"));
    for (const tag of fields)
      assert.equal(labels.filter((id) => id === attribute(tag, "id")).length, 1, `${locale}: ${tag}`);
    assert.deepEqual(Object.keys(fieldErrors), ["name", "email", "message"], `${locale}: the three asked fields`);
  }
  // A field with an error: the control is marked, and its description is the error, before the hint.
  const html = await renderAt("app/components/ContactField.tsx", "/fr/contact", {
    id: "cf-email",
    label: "Courriel",
    error: "Indiquez un courriel valide.",
    describedBy: "cf-privacy",
    children: (control) => createElement("input", { ...control, invalid: undefined, "data-bad": control.invalid }),
  });
  const [input] = tagsOf(html, "input");
  assert.equal(attribute(input, "id"), "cf-email");
  assert.equal(attribute(input, "data-bad"), "true");
  assert.equal(attribute(input, "aria-describedby"), "cf-email-error cf-privacy");
  assert.match(html, /<p\b(?=[^>]*id="cf-email-error")(?=[^>]*role="alert")[^>]*>Indiquez un courriel valide\.<\/p>/);
  const source = read("app/components/ContactForm.tsx");
  for (const field of ["name", "email", "message"])
    assert.match(source, new RegExp(`error=\\{errorOf\\("${field}"\\)\\}`), `${field}: its error is drawn`);
});

test("no line promises a delay or sends a failed message elsewhere", async () => {
  const delay =
    /jours? ouvrables?|business days?|sous (?:\d+|deux|trois|quelques) |within|\d+ ?h\b|24 heures|24 hours|rapidement|shortly/i;
  const elsewhere = /github|discussions|issue/i;
  assert.match("Nous répondons sous deux jours ouvrables.", delay, "the rule catches what it is for");
  for (const locale of LOCALES) {
    const { contactForm, contactPage } = messagesOf(locale);
    assert.doesNotMatch(JSON.stringify(contactForm), delay, `${locale}: the form`);
    assert.doesNotMatch(JSON.stringify(contactForm), elsewhere, `${locale}: the form sends nobody elsewhere`);
    assert.doesNotMatch(JSON.stringify(contactPage), delay, `${locale}: the page`);
    assert.doesNotMatch(textOf(await contact(locale)), /maquette|mock-up/i, `${locale}: no line of the mock-up`);
  }
});

test("public questions go to the four libraries only", async () => {
  assert.equal(LIBRARIES.length, 4);
  for (const locale of LOCALES) {
    const links = linksOf(await contact(locale)).filter(({ href }) => URL.parse(href)?.hostname === "github.com");
    assert.deepEqual(
      links.map((link) => link.href),
      LIBRARIES.map((library) => `${library.urls.repo}/issues`),
      locale,
    );
    for (const [index, library] of LIBRARIES.entries()) assert.ok(links[index].text.includes(library.name), locale);
    assert.ok(textOf(await contact(locale)).includes(getDictionary(locale).site.contactPage.publicNote), locale);
  }
});

test("the page says what happens next in three steps, and its title says who reads", async () => {
  const { generateMetadata } = await import(`@/${PAGE}`);
  const titles = { fr: "Contact : écrire à l’équipe de Krizaka", en: "Contact: write to the Krizaka team" };
  for (const locale of LOCALES) {
    const { steps, lead } = getDictionary(locale).site.contactPage;
    const html = await contact(locale);
    assert.equal(steps.length, 3, locale);
    assert.ok(steps[1].startsWith(locale === "fr" ? "Pour un projet, " : "For a project, "), `${locale}: the call`);
    for (const step of steps) assert.ok(textOf(html).includes(step), step);
    const { title, description } = await generateMetadata({ params: Promise.resolve({ locale }) });
    const said = typeof title === "string" ? title : title.absolute;
    assert.equal(said.replaceAll(/\s/g, " "), titles[locale], locale);
    assert.equal(description, lead, `${locale}: the page's lead`);
  }
});
