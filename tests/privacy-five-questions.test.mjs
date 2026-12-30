import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* Lesson 2 of « Cours du soir » asks every app five questions, « us too » (krizaka-internal#3307). The privacy page answers each
   one in a section with a stable anchor, in both languages: 1 what is collected (Law 25 s. 3.1), 2 where it goes and the
   assessment before it leaves Québec (s. 17), 3 access and deletion (s. 23 and the rights), 4 whether a machine decides alone
   (s. 12.1), 5 who tells you about a confidentiality incident (s. 3.5 to 3.8). Every sentence is what runs today: no register,
   assessment or delay we do not keep. */
const privacy = (l) =>
  JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8")).site.legal.privacy;
const section = (l, id) => privacy(l).sections.find((s) => s.id === id);
const text = (l, id) => section(l, id).paragraphs.join(" ");

const FIVE = ["collected", "outside-quebec", "rights", "automated-decisions", "incidents"];
const LOCALES = ["en", "fr"];
const ADDRESS = /[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/;

test("the five questions each have their anchor, in English and in French", () => {
  for (const l of LOCALES) for (const id of FIVE) assert.ok(section(l, id), `${l}: #${id}`);
});

test("the answers to the five questions show no e-mail address: the way in is the contact form", () => {
  for (const l of LOCALES) for (const id of FIVE) assert.doesNotMatch(text(l, id), ADDRESS, `${l}: #${id}`);
  for (const l of LOCALES)
    assert.match(text(l, "incidents"), /krizaka\.com\/contact/, `${l}: #incidents names the form`);
});

test("question 4: no decision about a person rests on a machine alone, and each product named says what it does", () => {
  const expected = {
    en: [
      /12\.1/,
      /based exclusively on automated processing/,
      /Verikora decides nothing/,
      /Folioviv/,
      /Kridoc/,
      /Sovkora/,
    ],
    fr: [
      /12\.1/,
      /fondée exclusivement sur un traitement automatisé/,
      /Verikora ne décide rien/,
      /Folioviv/,
      /Kridoc/,
      /Sovkora/,
    ],
  };
  for (const [l, patterns] of Object.entries(expected))
    for (const p of patterns) assert.match(text(l, "automated-decisions"), p, l);
});

test("question 5: the legal duty is stated, and the register is said to be in preparation, never kept", () => {
  const expected = {
    en: [/3\.5/, /3\.8/, /Commission d'accès à l'information/, /risk of serious injury/, /register is being set up/],
    fr: [
      /3\.5/,
      /3\.8/,
      /Commission d'accès à l'information/,
      /risque de préjudice sérieux/,
      /registre est en cours de mise en place/,
    ],
  };
  for (const [l, patterns] of Object.entries(expected))
    for (const p of patterns) assert.match(text(l, "incidents"), p, l);
  assert.doesNotMatch(text("en", "incidents"), /we keep a register|on call|within \d+ (?:hours|days)/i);
  assert.doesNotMatch(text("fr", "incidents"), /nous tenons un registre|de garde|dans les \d+ (?:heures|jours)/i);
});

test("s. 17: where the information goes outside Québec, and the assessment said to be unfinished, never done", () => {
  const expected = {
    en: [
      /section 17/,
      /Toronto/,
      /Ontario/,
      /United States/,
      /Cloudflare/,
      /assessment the law requires is not finished/,
    ],
    fr: [
      /article 17/,
      /Toronto/,
      /Ontario/,
      /États-Unis/,
      /Cloudflare/,
      /évaluation demandée par la loi n'est pas terminée/,
    ],
  };
  for (const [l, patterns] of Object.entries(expected))
    for (const p of patterns) assert.match(text(l, "outside-quebec"), p, l);
  assert.doesNotMatch(text("en", "outside-quebec"), /assessment (?:is|was) (?:done|complete)/i);
  assert.doesNotMatch(text("fr", "outside-quebec"), /évaluation (?:est|a été) (?:faite|terminée|réalisée)/i);
});

test("the audience paragraph says what the cookieless count keeps and what it never keeps (krizaka-internal#4122)", () => {
  for (const [l, kept, never] of [
    [
      "en",
      /one to a counter kept per page, per day and per referring website domain/,
      /does not store a cookie, an identifier, your IP address, your browser's description/,
    ],
    [
      "fr",
      /ajoute un à un compteur tenu par page, par jour et par domaine/,
      /ne conserve ni témoin, ni identifiant, ni votre adresse IP, ni la description de votre navigateur/,
    ],
  ]) {
    assert.match(text(l, "technical"), kept, l);
    assert.match(text(l, "technical"), never, l);
  }
  // The text the founder approved on 2026-12-30: the daily totals go to Grafana Cloud, and the blog counts nothing.
  for (const [l, sent] of [
    [
      "en",
      "Once a day, the visit totals per referring website (last day, last 7 and 30 days) go to Grafana Cloud, our dashboard service, hosted in Canada. That transfer holds no page read, no IP address and no identifier. Nothing is shared with any other third party. The blog (blog.krizaka.com) does not count its visits.",
    ],
    [
      "fr",
      "Une fois par jour, les totaux de visites par site d'origine (dernier jour, 7 et 30 derniers jours) partent vers Grafana Cloud, notre service de tableaux de bord, hébergé au Canada. Cet envoi ne contient ni page lue, ni adresse IP, ni identifiant. Rien n'est transmis à un autre tiers. Le blogue (blog.krizaka.com) ne compte pas ses visites.",
    ],
  ]) {
    assert.ok(text(l, "technical").includes(sent), l);
  }
  assert.match(
    text("en", "technical"),
    /This website counts its visits with its own servers, and nothing else measures them:/,
  );
  assert.match(
    text("fr", "technical"),
    /Ce site compte ses visites avec ses propres serveurs, et rien d'autre ne les mesure :/,
  );
  assert.doesNotMatch(text("en", "technical"), /shared with a third party/);
  assert.doesNotMatch(text("fr", "technical"), /transmis à un tiers/);
  assert.doesNotMatch(text("en", "technical"), /measures no audience today/);
});

test("the privacy page's date follows this change, and the page reads it before the shared date", () => {
  assert.match(privacy("en").updated, /December 30, 2026/);
  assert.match(privacy("fr").updated, /30 décembre 2026/);
  const page = readFileSync(new URL("../app/components/LegalPage.tsx", import.meta.url), "utf8");
  assert.match(page, /"updated" in doc/, "LegalPage reads site.legal.<page>.updated first");
});

test("the privacy page claims no conformity or certification", () => {
  for (const l of LOCALES) assert.doesNotMatch(JSON.stringify(privacy(l)), /conforme|compliant|compliance|certifi/i, l);
});

test("the list of providers names Grafana Cloud, which receives the visit totals (krizaka-internal#4794)", () => {
  assert.match(
    text("en", "processors"),
    /Grafana Cloud — receives this website's visit totals once a day \(Canada\)\./,
  );
  assert.match(
    text("fr", "processors"),
    /Grafana Cloud — reçoit une fois par jour les totaux de visites de ce site \(Canada\)\./,
  );
});

/* The blog has a newsletter: the page once said « there is no mailing list » (krizaka-internal#8625). */
test("the newsletter section says what is kept, where, who sends and how to leave, and no line denies the list", () => {
  const expected = {
    en: [
      /only when you open the confirmation link/,
      /your address, the language you chose, and the date and source of your consent/,
      /kept in our own database, hosted by DigitalOcean in Toronto/,
      /sent by Mailgun \(Sinch\), whose servers are in the United States/,
      /Unsubscribing deletes your address from the list/,
    ],
    fr: [
      /seulement quand vous ouvrez le lien de confirmation/,
      /votre adresse, la langue choisie, et la date et la source de votre consentement/,
      /gardée dans notre base de données, chez DigitalOcean, à Toronto/,
      /envoyés par Mailgun \(Sinch\), dont les serveurs sont aux États-Unis/,
      /Se désinscrire supprime votre adresse de la liste/,
    ],
  };
  for (const [l, patterns] of Object.entries(expected)) {
    assert.ok(section(l, "newsletter"), `${l}: #newsletter`);
    for (const p of patterns) assert.match(text(l, "newsletter"), p, l);
    assert.doesNotMatch(JSON.stringify(privacy(l)), /there is no mailing list|il n'y a aucune liste d'envoi/, l);
  }
});

test("the form, the summary, the providers and « Outside Québec » name the newsletter where it is concerned", () => {
  const expected = {
    en: {
      form: /^On krizaka\.com, the only way/,
      newsletter: /the blog's newsletter/i,
      assessment: /not finished, neither for this website nor for the newsletter/,
    },
    fr: {
      form: /^Sur krizaka\.com, le formulaire de contact est la seule façon/,
      newsletter: /l'infolettre du blogue/i,
      assessment: /n'est pas terminée, ni pour ce site ni pour l'infolettre/,
    },
  };
  for (const [l, { form, newsletter, assessment }] of Object.entries(expected)) {
    assert.match(text(l, "collected"), form, l);
    assert.match(privacy(l).metaDescription, newsletter, l);
    for (const name of ["DigitalOcean", "Mailgun", "Cloudflare"]) {
      const line = section(l, "processors").paragraphs.find((p) => p.startsWith(`${name} —`));
      assert.match(line, newsletter, `${l}: ${name}`);
    }
    assert.match(text(l, "outside-quebec"), newsletter, l);
    assert.match(text(l, "outside-quebec"), assessment, l);
  }
});
