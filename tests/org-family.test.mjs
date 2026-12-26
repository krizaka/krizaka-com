import assert from "node:assert/strict";
import test from "node:test";

import { org } from "@krizaka/org";

import "./helpers/render.mjs";

const { APPLICATIONS, LIBRARIES, METHOD, sentenceOf } = await import("@/lib/family");
const { PRODUCT_IDS } = await import("@/lib/product-hosts");
const { buildAboutJsonLd, buildSiteGraph } = await import("@/lib/structured-data");
const { getDictionary } = await import("@/lib/i18n");

// The structured data gives the sentences of the pages (krizaka-internal#8109): the family is the org's, no word is typed here.
const LOCALES = ["fr", "en"];
const graphOf = (locale) => buildSiteGraph(locale)["@graph"];
const nodeOf = (locale, member) => graphOf(locale).find(({ name }) => name === member.name);

test("a product node says no code, no licence, no price", () => {
  assert.equal(APPLICATIONS.length, 4);
  for (const locale of LOCALES)
    for (const product of APPLICATIONS) {
      const { publisher, ...said } = nodeOf(locale, product);
      assert.deepEqual(said, {
        "@type": "SoftwareApplication",
        "@id": `${product.urls.site}/#software`,
        name: product.name,
        url: product.urls.site,
        description: sentenceOf(product, locale),
      });
      assert.match(publisher["@id"], /\/#organization$/);
    }
});

test("Krizaka Agents, a method, is described as no application", () => {
  assert.equal(METHOD.id, "agents");
  for (const locale of LOCALES) assert.equal(nodeOf(locale, METHOD), undefined, locale);
});

test("the libraries keep their repository, the Lab is not listed", () => {
  assert.equal(LIBRARIES.length, 4);
  for (const locale of LOCALES) {
    for (const library of LIBRARIES) {
      const node = nodeOf(locale, library);
      assert.equal(node["@type"], "SoftwareSourceCode");
      assert.equal(node.codeRepository, library.urls.repo);
      assert.equal(node.license, "https://www.apache.org/licenses/LICENSE-2.0");
      assert.equal(node.description, sentenceOf(library, locale));
    }
    assert.doesNotMatch(JSON.stringify(graphOf(locale)), /Krizaka Lab|lab\.krizaka\.com/);
  }
});

test("the Organization says who Krizaka works for, owns its family and claims nothing the pages do not say", () => {
  for (const locale of LOCALES) {
    const [organization, , ...owned] = graphOf(locale);
    assert.equal(organization.description, getDictionary(locale).site.home.hero.lead);
    assert.deepEqual(
      organization.owns,
      owned.map((node) => ({ "@id": node["@id"] })),
    );
    assert.equal(owned.length, APPLICATIONS.length + LIBRARIES.length);
    for (const key of ["codeRepository", "isAccessibleForFree", "foundingDate"]) assert.ok(!(key in organization), key);
    assert.doesNotMatch(JSON.stringify(organization.knowsAbout), /Sovereign AI|Open-source/);
  }
});

test("the About page is described as the page of the company", () => {
  for (const locale of LOCALES) {
    const { metaTitle: name, lead: description } = getDictionary(locale).site.about;
    const node = buildAboutJsonLd(locale, { name, description });
    assert.equal(node["@type"], "AboutPage");
    assert.equal(node.url, `https://www.krizaka.com/${locale}/about`);
    assert.deepEqual(node.mainEntity, { "@id": "https://www.krizaka.com/#organization" });
  }
});

// The old addresses /products/<id> lead to a product with a brand and a domain of its own; Krizaka Agents never had one here.
test("PRODUCT_IDS are the org's products, those with a domain of their own", () => {
  assert.deepEqual(
    [...PRODUCT_IDS],
    org.products.map(({ id }) => id),
  );
});
