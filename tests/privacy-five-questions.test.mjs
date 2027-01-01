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

test("the page says that krizaka.com and the blog count no visit, and that agents.krizaka.com alone does", () => {
  const expected = {
    en: "This website does not count its visits today, and nothing else measures them: no analytics tool, no advertising, no tracking pixel and no social-network widget. The blog (blog.krizaka.com) does not count its visits either.",
    fr: "Ce site ne compte pas ses visites aujourd'hui, et rien d'autre ne les mesure : ni outil d'analyse, ni publicité, ni pixel de suivi, ni gadget de réseau social. Le blogue (blog.krizaka.com) ne compte pas les siennes non plus.",
  };
  // A visit counter that starts changes this text in the same pull request.
  const counted =
    /Grafana|visit count|visit totals|comptage|totaux de visites|counter|compteur|counts live|comptes sont dans/i;
  for (const l of LOCALES) {
    assert.ok(section(l, "technical").paragraphs.includes(expected[l]), l);
    // Only the section of agents.krizaka.com, and the lines of the two providers that run its counter, may speak of a count.
    for (const { id, paragraphs } of privacy(l).sections)
      for (const p of paragraphs)
        if (counted.test(p)) {
          assert.ok(["agents-visits", "processors"].includes(id), `${l}: ${id}`);
          const sites = p.match(/\b(?:www\.)?[a-z]+\.(?:krizaka\.)?com\b/g);
          assert.deepEqual([...new Set(sites)], ["agents.krizaka.com"], `${l}: ${id}`);
        }
  }
});

/* The footer of agents.krizaka.com leads here, so the section comes online before its visit counter does (krizaka-internal#8724). */
test("the page says how the visits of agents.krizaka.com are counted, what the browser keeps and how to refuse", () => {
  const expected = {
    en: /country.*device.*date of your last visit.*Cloudflare.*Grafana Cloud, in Canada.*agents\.krizaka\.com\/\?visits=off/,
    fr: /pays.*appareil.*date de votre dernière visite.*Cloudflare.*Grafana Cloud, au Canada.*agents\.krizaka\.com\/fr\/\?visits=off/,
  };
  const providers = {
    en: [
      /^Cloudflare — .*runs the visit counter of agents\.krizaka\.com\.$/,
      /^Grafana Cloud — .*no information about a person\.$/,
    ],
    fr: [
      /^Cloudflare — .*fait fonctionner le compteur de visites de agents\.krizaka\.com\.$/,
      /^Grafana Cloud — .*sans aucun renseignement sur une personne\.$/,
    ],
  };
  for (const l of LOCALES) {
    assert.match(text(l, "agents-visits"), expected[l], l);
    for (const line of providers[l])
      assert.ok(
        section(l, "processors").paragraphs.some((p) => line.test(p)),
        `${l}: ${line}`,
      );
  }
});

/* The contact form loads Cloudflare's script: the exception is a note right under the sentence it corrects (krizaka-internal#8625). */
test("the sentence on scripts carries its note right under it: the bot check comes from Cloudflare", () => {
  const expected = {
    en: [
      "Fonts and scripts are served by krizaka.com itself.*",
      "* Except the contact form's bot-check script, which comes from Cloudflare.",
    ],
    fr: [
      "Les polices et scripts sont servis par krizaka.com lui-même.*",
      "* Sauf le script anti-robot du formulaire de contact, qui vient de Cloudflare.",
    ],
  };
  for (const [l, [sentence, note]] of Object.entries(expected)) {
    const { paragraphs } = section(l, "technical");
    const at = paragraphs.findIndex((p) => p.endsWith(sentence));
    assert.ok(at >= 0, l);
    assert.equal(paragraphs[at + 1], note, l);
  }
});

/* The footers of these sites lead to this page, and Cloudflare sets its security cookie on the three of them (krizaka-internal#8825). */
test("the section on cookies names the security cookie of the blog, ui and java sites, and its 30 minutes", () => {
  const expected = {
    en: /__cf_bm, is set on blog\.krizaka\.com, ui\.krizaka\.com and java\.krizaka\.com by Cloudflare.*expires after 30 minutes of inactivity.*neither to count visits nor for advertising/,
    fr: /__cf_bm, est déposé sur blog\.krizaka\.com, ui\.krizaka\.com et java\.krizaka\.com par Cloudflare.*expire après 30 minutes d'inactivité.*ni à compter les visites, ni à la publicité/,
  };
  for (const l of LOCALES) {
    const cookies = privacy(l).sections.find(({ id }) => id === "cookies");
    assert.ok(
      cookies.paragraphs.some((paragraph) => expected[l].test(paragraph)),
      l,
    );
  }
});

/* Cloudflare stands in front of the site and sets __cf_bm on every answer (krizaka-internal#8625). */
test("the page names the security cookie of Cloudflare, and says that the website's traffic goes through it", () => {
  const expected = {
    en: {
      cookie: /__cf_bm, is set by Cloudflare.*expires after 30 minutes of inactivity/,
      traffic: /^Cloudflare — carries this website's traffic and protects it against bots/,
      outside: /This website's traffic and the bot check go through Cloudflare/,
      denied: /no third-party cookie|both items/,
    },
    fr: {
      cookie: /__cf_bm, est déposé par Cloudflare.*expire après 30 minutes d'inactivité/,
      traffic: /^Cloudflare — achemine le trafic de ce site et le protège contre les robots/,
      outside: /Le trafic de ce site et la vérification anti-robot passent par Cloudflare/,
      denied: /aucun témoin tiers|un seul témoin|ces deux éléments/i,
    },
  };
  for (const [l, { cookie, traffic, outside, denied }] of Object.entries(expected)) {
    assert.match(text(l, "cookies"), cookie, l);
    assert.ok(
      section(l, "processors").paragraphs.some((p) => traffic.test(p)),
      l,
    );
    assert.match(text(l, "outside-quebec"), outside, l);
    assert.doesNotMatch(JSON.stringify(privacy(l)), denied, l);
  }
});

test("the privacy page's date follows this change, and the page reads it before the shared date", () => {
  assert.match(privacy("en").updated, /January 1, 2027/);
  assert.match(privacy("fr").updated, /1er janvier 2027/);
  const page = readFileSync(new URL("../app/components/LegalPage.tsx", import.meta.url), "utf8");
  assert.match(page, /"updated" in doc/, "LegalPage reads site.legal.<page>.updated first");
});

test("the privacy page claims no conformity or certification", () => {
  for (const l of LOCALES) assert.doesNotMatch(JSON.stringify(privacy(l)), /conforme|compliant|compliance|certifi/i, l);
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
