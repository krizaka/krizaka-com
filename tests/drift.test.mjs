import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { CRITERIA } from "../scripts/dev-preview-lib.mjs";
import { publicRepositories, shopUrls, statusFindings, urlFindings, verdict } from "../scripts/drift-lib.mjs";

// The weekly drift check (scripts/check-drift.mjs): a changed source changes the finding; a missing source fails.
const TODAY = "2026-10-31";
const checklist = (product, over = {}) => {
  const criteria = {};
  for (const id of CRITERIA) criteria[id] = { evidence: `https://example.com/${id}`, checked: "2026-10-30", ...over };
  return { version: 1, product, criteria };
};

test("a complete checklist under a lower status is a drift: the source moved", () => {
  const f = statusFindings({ verikora: "development" }, { verikora: checklist("verikora") }, { today: TODAY });
  assert.equal(f.length, 1);
  assert.equal(f[0].kind, "drift");
  assert.match(f[0].message, /supports "devPreview"/);
});

test("the same product with an incomplete checklist is in line: no finding", () => {
  const c = checklist("verikora");
  c.criteria["journey.core"] = { evidence: null, gap: "not yet" };
  assert.deepEqual(statusFindings({ verikora: "development" }, { verikora: c }, { today: TODAY }), []);
});

test("devPreview over an incomplete checklist is a drift; an unreadable checklist is missing", () => {
  const c = checklist("sovkora");
  c.criteria["site.healthy"] = { evidence: null };
  const f = statusFindings({ sovkora: "devPreview", folioviv: "development" }, { sovkora: c }, { today: TODAY });
  assert.deepEqual(
    f.map((x) => [x.claim, x.kind]),
    [
      ["sovkora.status", "drift"],
      ["folioviv.status", "missing"],
    ],
  );
});

test("a video or a poster that does not answer is missing, and the verdict fails loudly", () => {
  const url = "https://cdn.example/sites/www/brand-films/relay.0123456789.mp4";
  const f = urlFindings("media", { [url]: 404, "https://cdn.example/ok": 200, "https://cdn.example/down": null });
  assert.equal(f.length, 2);
  const v = verdict(f);
  assert.equal(v.ok, false);
  assert.equal(v.missing, 2);
});

test("drift alone passes (the log says what to correct) unless strict", () => {
  const f = statusFindings({ verikora: "development" }, { verikora: checklist("verikora") }, { today: TODAY });
  assert.equal(verdict(f).ok, true);
  assert.equal(verdict(f, { strict: true }).ok, false);
});

test("the weekly check writes nothing: it reads, and holds no token that writes", () => {
  const workflow = readFileSync(new URL("../.github/workflows/drift.yml", import.meta.url), "utf8");
  assert.match(workflow, /^permissions:\n {2}contents: read\n(?! )/m);
  assert.doesNotMatch(workflow, /: write|secrets\.|git push|gh pr/);
});

test("every demo-shop address a public page links is found, once, so the weekly check can fetch it (A4)", () => {
  const text =
    'a href="https://pattes-saint-henri.folioviv.shop/" and https://pattes-saint-henri.folioviv.shop/ again, https://www.folioviv.com, https://x.folioviv.shop/menu?a=1)';
  assert.deepEqual(shopUrls(text), ["https://pattes-saint-henri.folioviv.shop/", "https://x.folioviv.shop/menu?a=1"]);
  assert.deepEqual(shopUrls("nothing here"), []);
});

test("a shop address that does not answer fails the check (TLS error = unreachable)", () => {
  const f = urlFindings("shop addresses", { "https://pattes-saint-henri.folioviv.shop/": null });
  assert.equal(verdict(f).ok, false);
  assert.match(verdict(f).lines[0], /unreachable/);
});

test("no public source links a *.folioviv.shop address today (its TLS handshake fails, krizaka-internal#1907)", () => {
  const files = ["lib", "app", "messages", "content"].flatMap((d) =>
    readdirSync(new URL(`../${d}/`, import.meta.url), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name)),
  );
  const found = files.flatMap((f) => shopUrls(readFileSync(f, "utf8")));
  assert.deepEqual(found, []);
});

test("the drift check lists the public repositories of the organisation, never a product's", () => {
  const members = [
    { id: "ui", kind: "library", visibility: "public", urls: { repo: "https://github.com/krizaka/krizaka-ui" } },
    { id: "hidden", kind: "library", visibility: "private", urls: { repo: "https://github.com/krizaka/hidden" } },
    { id: "norepo", kind: "library", visibility: "public", urls: {} },
    { id: "sov", kind: "product", visibility: "public", urls: { repo: "https://github.com/krizaka/sovkora" } },
  ];
  assert.deepEqual(publicRepositories(members), ["https://github.com/krizaka/krizaka-ui"]);
});
