import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FOREIGN_WRITERS } from "../scripts/bunny-layout.mjs";
import {
  check,
  checkManifestPrWithTools,
  hashOf,
  logicalPath,
  main,
  openManifestPrWithTools,
  plan,
  prune,
  publishReadme,
  purgeUnhashed,
  readManifest,
  versioned,
  writeSiteRegistry,
} from "../scripts/cdn-assets.mjs";

const cfg = { apiKey: "secret-key", zone: "kz-zone", endpoint: "storage.bunnycdn.com", pullZone: "cdn.example.net" };
const env = {
  MEDIA_STORAGE_API_KEY: "secret-key",
  MEDIA_STORAGE_ZONE: "kz-zone",
  MEDIA_CDN_HOSTNAME: "cdn.example.net",
};

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "cdn-assets-"));
  mkdirSync(join(dir, "tour"));
  writeFileSync(join(dir, "tour", "alex-bid.mp4"), "mp4");
  writeFileSync(join(dir, "tour", "alex-bid.jpg"), "jpg");
  writeFileSync(join(dir, "tour", ".DS_Store"), "x");
  return dir;
}

function recorder(status = 200) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET", headers: init.headers ?? {} });
    return { ok: status >= 200 && status < 300, status, json: async () => [] };
  };
  return { calls, fetchImpl };
}

test("versioned names and logical paths", () => {
  assert.equal(versioned("products/yomizaka/tour/alex-bid.mp4", "abc"), "products/yomizaka/tour/alex-bid.abc.mp4");
  assert.throws(() => versioned("products/x/noext", "abc"));
  assert.equal(logicalPath("/products/yomizaka/tour/"), "products/yomizaka/tour");
  assert.throws(() => logicalPath("../etc"));
  assert.throws(() => logicalPath("Products/X Y"));
  assert.equal(hashOf("mp4").length, 10);
});

test("plan maps a directory under --to, hidden files left out", () => {
  const dir = fixture();
  assert.deepEqual(
    plan(join(dir, "tour"), "products/yomizaka/tour").map((f) => f.logical),
    ["products/yomizaka/tour/alex-bid.jpg", "products/yomizaka/tour/alex-bid.mp4"],
  );
  assert.deepEqual(
    plan(join(dir, "tour", "alex-bid.mp4"), "home/backdrop").map((f) => f.logical),
    ["home/backdrop/alex-bid.mp4"],
  );
});

test("upload sends versioned files, records them, and skips what is already there", async () => {
  const dir = fixture();
  const manifestFile = join(dir, "cdn-manifest.json");
  const logs = [];
  const { calls, fetchImpl } = recorder();
  await main(["upload", join(dir, "tour"), "--to", "products/verikora/tour"], {
    env,
    fetchImpl,
    log: (l) => logs.push(l),
    manifestFile,
    openManifestPr: async () => "https://github.com/krizaka/krizaka-com/pull/1",
  });
  const puts = calls.filter((c) => c.method === "PUT");
  assert.equal(puts.length, 2);
  assert.equal(
    puts[1].url,
    `https://storage.bunnycdn.com/kz-zone/sites/verikora/tour/alex-bid.${hashOf("mp4")}.mp4`,
    "layout v2: sites/<site>/<kind>/",
  );
  assert.equal(puts[1].headers["Content-Type"], "video/mp4");
  const manifest = JSON.parse(readFileSync(manifestFile, "utf8"));
  assert.deepEqual(manifest, {
    root: "sites",
    files: {
      "products/verikora/tour/alex-bid.jpg": hashOf("jpg"),
      "products/verikora/tour/alex-bid.mp4": hashOf("mp4"),
    },
  });
  assert.ok(!logs.join("\n").includes("secret-key"), "the key is never printed");

  const again = recorder();
  await main(["upload", join(dir, "tour"), "--to", "products/verikora/tour"], {
    env,
    fetchImpl: again.fetchImpl,
    log: () => {},
    manifestFile,
    openManifestPr: async () => {
      throw new Error("no PR needed when nothing changed");
    },
  });
  assert.equal(again.calls.filter((c) => c.method === "PUT").length, 0, "idempotent by hash");
});

test("an upload for Kridoc's home lands under its site", async () => {
  const dir = fixture();
  const manifestFile = join(dir, "cdn-manifest.json");
  const { calls, fetchImpl } = recorder();
  await main(["upload", join(dir, "tour"), "--to", "products/kridoc/home"], {
    env,
    fetchImpl,
    log: () => {},
    manifestFile,
    openManifestPr: async () => "https://github.com/krizaka/krizaka-com/pull/1",
  });
  assert.deepEqual(
    calls.filter((c) => c.method === "PUT").map((c) => c.url),
    ["jpg", "mp4"].map(
      (ext) => `https://storage.bunnycdn.com/kz-zone/sites/kridoc/home/alex-bid.${hashOf(ext)}.${ext}`,
    ),
  );
  assert.deepEqual(JSON.parse(readFileSync(manifestFile, "utf8")).files, {
    "products/kridoc/home/alex-bid.jpg": hashOf("jpg"),
    "products/kridoc/home/alex-bid.mp4": hashOf("mp4"),
  });
});

test("a dry run sends nothing and writes nothing", async () => {
  const dir = fixture();
  const manifestFile = join(dir, "cdn-manifest.json");
  const { calls, fetchImpl } = recorder();
  await main(["upload", join(dir, "tour"), "--to", "products/yomizaka/tour", "--dry-run"], {
    env: {},
    fetchImpl,
    log: () => {},
    manifestFile,
  });
  assert.equal(calls.length, 0);
  assert.ok(!existsSync(manifestFile));
});

test("check reports what the pull zone does not serve", async () => {
  const manifest = { root: "site", files: { "home/backdrop/orazaka.jpg": "abc" } };
  const { fetchImpl } = recorder(404);
  const failed = await check({ cfg, manifest, fetchImpl, log: () => {} });
  assert.deepEqual(failed, [{ url: "https://cdn.example.net/site/home/backdrop/orazaka.abc.jpg", status: 404 }]);
});

test("prune deletes only objects the manifest no longer names, and only with --yes", async () => {
  const manifest = { root: "site", files: { "home/backdrop/orazaka.jpg": "new" } };
  const listing = {
    "https://storage.bunnycdn.com/kz-zone/site/": [{ ObjectName: "home", IsDirectory: true }],
    "https://storage.bunnycdn.com/kz-zone/site/home/": [{ ObjectName: "backdrop", IsDirectory: true }],
    "https://storage.bunnycdn.com/kz-zone/site/home/backdrop/": [
      { ObjectName: "orazaka.new.jpg", IsDirectory: false },
      { ObjectName: "orazaka.old.jpg", IsDirectory: false },
    ],
  };
  const deleted = [];
  const fetchImpl = async (url, init = {}) => {
    if (init.method === "DELETE") deleted.push(url);
    return { ok: true, status: 200, json: async () => listing[url] ?? [] };
  };
  assert.deepEqual(await prune({ cfg, manifest, fetchImpl, log: () => {} }), ["site/home/backdrop/orazaka.old.jpg"]);
  assert.equal(deleted.length, 0);
  await prune({ cfg, manifest, yes: true, fetchImpl, log: () => {} });
  assert.deepEqual(deleted, ["https://storage.bunnycdn.com/kz-zone/site/home/backdrop/orazaka.old.jpg"]);
});

test("the committed manifest names every media the site draws", () => {
  const { root, files } = readManifest();
  assert.equal(root, "sites", "layout v2");
  const need = [
    // The vertical clip the /docs/ui examples play (lib/ui-example-props.ts).
    ...["mp4", "jpg"].map((e) => `home/kit/challenge-v.${e}`),
  ];
  for (const path of need) assert.match(files[path] ?? "", /^[0-9a-f]{10}$/, path);
  // The products carry their own media on their own sites, except the areas www.sovkora.com reads from this manifest under sites/sovkora/ (home, web steps, mobile, films, video, gallery, gallery-video, compare, cinema, showcase; krizaka-internal#7455, #7687): no product page recording, gallery or doc screenshot is left —
  // but the recordings www.sovkora.com plays (its home take and web steps: sovkora-web-client reads this manifest) and the film and clips www.sovkora.com plays (products/sovkora/films/) and the phone clips of Orazaka's mobile app as the demo persona (products/sovkora/mobile/, sovkora-web-client#245).
  const gone = Object.keys(files).filter((path) =>
    /^(docs\/sovkora\/|home\/backdrop\/|home\/kit-native\/|home\/kit\/(frames|reel)|products\/sovkora\/(?!home\/|web\/step-|mobile\/|films\/|video\/|gallery\/|gallery-video\/|compare\/|cinema\/|showcase\/))/.test(
      path,
    ),
  );
  assert.deepEqual(gone, []);
  // Only the products krizaka.com presents keep media here; the departed products' folders are gone (krizaka/.github#413).
  const unknownProduct = /^(products|people)\/(?!(sovkora|verikora|folioviv|kridoc|ui)\/)[a-z]+\//;
  assert.ok(!unknownProduct.test("products/kridoc/home/add-en.mp4"), "Kridoc is a product of this manifest");
  assert.ok(unknownProduct.test("products/nosuch/home/a.mp4"), "an unknown product is refused");
  assert.ok(unknownProduct.test("products/kridocx/home/a.mp4"), "a name that only starts like a product too");
  assert.deepEqual(
    Object.keys(files).filter((path) => unknownProduct.test(path)),
    [],
  );
});

test("prune never deletes what the product sites carry themselves", async () => {
  const manifest = { root: "site", files: { "home/backdrop/orazaka.jpg": "newnewnew1" } };
  const listing = {
    "https://storage.bunnycdn.com/kz-zone/site/": [{ ObjectName: "products", IsDirectory: true }],
    "https://storage.bunnycdn.com/kz-zone/site/products/": [
      { ObjectName: "orazaka", IsDirectory: true },
      { ObjectName: "yomizaka", IsDirectory: true },
    ],
    "https://storage.bunnycdn.com/kz-zone/site/products/orazaka/": [
      { ObjectName: "clip.abcdef1234.mp4", IsDirectory: false },
    ],
    "https://storage.bunnycdn.com/kz-zone/site/products/yomizaka/": [
      { ObjectName: "clip.abcdef1234.mp4", IsDirectory: false },
    ],
  };
  const fetchImpl = async (url) => ({ ok: true, status: 200, json: async () => listing[url] ?? [] });
  assert.deepEqual(await prune({ cfg, manifest, fetchImpl, log: () => {} }), []);
});

test("uploads are refused outside the areas of site/", () => {
  assert.throws(() => logicalPath("pr-assets/x/y.png"), /not an area/);
  assert.throws(() => logicalPath("krizaka-assets/home"), /not an area/);
  for (const area of ["home", "products/yomizaka/tour", "docs/yomizaka/mobile", "people/ui"])
    assert.equal(logicalPath(area), area);
});

test("prune never touches what other sites own: the products' media and the blog's (site/blog/, named by krizaka-blog)", async () => {
  assert.ok(FOREIGN_WRITERS.includes("site/blog/"));
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET" });
    const tree = {
      "/site/": [{ ObjectName: "blog", IsDirectory: true }],
      "/site/blog/": [{ ObjectName: "shared", IsDirectory: true }],
      "/site/blog/shared/": [{ ObjectName: "a.abc.webp", IsDirectory: false, LastChanged: "2020-01-01T00:00:00" }],
    };
    const key = Object.keys(tree).find((k) => url.endsWith(k));
    return { ok: true, status: 200, json: async () => (key ? tree[key] : []) };
  };
  await prune({ cfg, manifest: { root: "site", files: {} }, yes: true, fetchImpl, log: () => {} });
  assert.equal(calls.filter((c) => c.method === "DELETE").length, 0);
});

test("prune lists nothing under Orazaka's own clips (gallery-video/, video/), which its GPU batch writes", async () => {
  const manifest = { root: "site", files: { "products/yomizaka/tour/x.jpg": "abcdef1234" } };
  const listing = {
    "https://storage.bunnycdn.com/kz-zone/site/": [{ ObjectName: "products", IsDirectory: true }],
    "https://storage.bunnycdn.com/kz-zone/site/products/": [{ ObjectName: "orazaka", IsDirectory: true }],
    "https://storage.bunnycdn.com/kz-zone/site/products/orazaka/": [
      { ObjectName: "gallery-video", IsDirectory: true },
      { ObjectName: "video", IsDirectory: true },
    ],
    "https://storage.bunnycdn.com/kz-zone/site/products/orazaka/gallery-video/": [
      { ObjectName: "scene.0123456789.mp4", IsDirectory: false },
    ],
    "https://storage.bunnycdn.com/kz-zone/site/products/orazaka/video/": [
      { ObjectName: "clip.0123456789-poster.webp", IsDirectory: false },
    ],
  };
  const fetchImpl = async (url) => ({ ok: true, status: 200, json: async () => listing[url] ?? [] });
  assert.deepEqual(await prune({ cfg, manifest, fetchImpl, log: () => {} }), []);
});

test("purgeUnhashed: POSTs the Bunny purge of the file's URL with the account key (not the storage key)", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200 };
  };
  assert.equal(
    await purgeUnhashed({ cfg, paths: ["org/v1/org.json"], accountKey: "acct", fetchImpl, log: () => {} }),
    true,
  );
  assert.equal(
    calls[0].url,
    "https://api.bunny.net/purge?url=https%3A%2F%2Fcdn.example.net%2Forg%2Fv1%2Forg.json&async=false",
  );
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.AccessKey, "acct");
});
test("purgeUnhashed: without the account key it says so and calls nothing; a refusal is reported", async () => {
  const lines = [];
  assert.equal(
    await purgeUnhashed({
      cfg,
      paths: ["README.txt"],
      fetchImpl: () => assert.fail("no call"),
      log: (l) => lines.push(l),
    }),
    false,
  );
  assert.match(lines[0], /MEDIA_ACCOUNT_API_KEY is not set/);
  const refused = await purgeUnhashed({
    cfg,
    paths: ["README.txt"],
    accountKey: "a",
    fetchImpl: async () => ({ ok: false, status: 401 }),
    log: (l) => lines.push(l),
  });
  assert.equal(refused, false);
  assert.match(lines[1], /NOT purged: HTTP 401/);
});
test("publishReadme: uploads README.txt, then purges it", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method });
    return { ok: true, status: 200 };
  };
  await publishReadme({ cfg, accountKey: "acct", fetchImpl, log: () => {} });
  assert.deepEqual(
    calls.map((c) => c.method),
    ["PUT", "POST"],
  );
  assert.match(calls[1].url, /api\.bunny\.net\/purge\?url=.*README\.txt/);
});

test("every manifest key resolves to a layout path without a doubled segment", async () => {
  const { readManifest, objectPath, ROOT } = await import("../scripts/cdn-assets.mjs");
  const manifest = readManifest();
  const bad = [];
  for (const [path, hash] of Object.entries(manifest.files ?? manifest.sites ?? {})) {
    const object = objectPath(ROOT, path, hash);
    if (/(^|\/)([^/]+)\/\2(\/|$)/.test(object)) bad.push(`${path} -> ${object}`);
  }
  assert.deepEqual(bad, []);
});

test("an upload rebuilds the asset registry and commits it with the manifest (krizaka-internal#4482)", async () => {
  const dir = fixture();
  const manifestFile = join(dir, "cdn-manifest.json");
  const registryFile = join(dir, "assets.json");
  const opened = [];
  const rebuilt = [];
  await main(["upload", join(dir, "tour"), "--to", "products/verikora/tour"], {
    env,
    fetchImpl: recorder().fetchImpl,
    log: () => {},
    manifestFile,
    refreshRegistry: async () => {
      rebuilt.push(JSON.parse(readFileSync(manifestFile, "utf8")).files);
      return registryFile;
    },
    openManifestPr: async (arg) => {
      opened.push(arg);
      return "https://github.com/krizaka/krizaka-com/pull/9";
    },
  });
  assert.equal(rebuilt.length, 1, "the registry is rebuilt once");
  assert.ok(rebuilt[0]["products/verikora/tour/alex-bid.mp4"], "after the manifest is written");
  assert.equal(opened[0].registryFile, registryFile);
});

test("an upload opens (or extends) its manifest PR in the same command, and fails loudly without one", async () => {
  const dir = fixture();
  const manifestFile = join(dir, "cdn-manifest.json");
  const opened = [];
  const logs = [];
  await main(["upload", join(dir, "tour"), "--to", "products/verikora/tour"], {
    env,
    fetchImpl: recorder().fetchImpl,
    log: (l) => logs.push(l),
    manifestFile,
    openManifestPr: async (arg) => {
      opened.push(arg);
      return "https://github.com/krizaka/krizaka-com/pull/9";
    },
  });
  assert.equal(opened.length, 1);
  assert.equal(opened[0].manifestFile, manifestFile);
  assert.deepEqual(opened[0].files.sort(), [
    "products/verikora/tour/alex-bid.jpg",
    "products/verikora/tour/alex-bid.mp4",
  ]);
  assert.ok(logs.some((l) => l.includes("pull/9")));
  for (const openManifestPr of [
    async () => undefined,
    async () => {
      throw new Error("gh down");
    },
  ]) {
    const other = join(mkdtempSync(join(tmpdir(), "cdn-assets-")), "cdn-manifest.json");
    await assert.rejects(
      main(["upload", join(dir, "tour"), "--to", "products/verikora/tour"], {
        env,
        fetchImpl: recorder().fetchImpl,
        log: () => {},
        manifestFile: other,
        openManifestPr,
      }),
      /no manifest PR/,
    );
  }
});

test("prune keeps an object uploaded in the last 7 days that no merged manifest lists, and names who holds it", async () => {
  const now = Date.parse("2026-11-20T12:00:00Z");
  const manifest = { root: "sites", files: {} };
  const listing = {
    "/site/": [],
    "/sites/": [{ ObjectName: "www", IsDirectory: true }],
    "/sites/www/": [{ ObjectName: "home", IsDirectory: true }],
    "/sites/www/home/": [
      { ObjectName: "cover.abc.webp", IsDirectory: false, LastChanged: "2026-11-18T12:00:00" },
      { ObjectName: "old.abc.webp", IsDirectory: false, LastChanged: "2026-10-01T12:00:00" },
    ],
  };
  const fetchImpl = async (url, init = {}) => {
    const key = Object.keys(listing).find((k) => url.endsWith(k));
    return { ok: true, status: 200, json: async () => (key ? listing[key] : []), method: init.method };
  };
  const m = { root: "sites", files: { "home/x.webp": "1234567890" } };
  const logs = [];
  const deleted = await prune({
    cfg,
    manifest: m,
    yes: false,
    now,
    fetchImpl,
    log: (l) => logs.push(l),
    extraKeep: new Set(["sites/www/home/cover.abc.webp"]),
    holders: new Map([["sites/www/home/cover.abc.webp", ["wip/krizaka-com-9999"]]]),
  });
  assert.deepEqual(deleted, ["sites/www/home/old.abc.webp"], "the 2-day-old object is never a candidate");
  assert.match(logs.join("\n"), /cover\.abc\.webp.*not in the merged manifest.*wip\/krizaka-com-9999/);
  // Unheld too: kept for 7 days.
  const logs2 = [];
  const d2 = await prune({ cfg, manifest: m, now, fetchImpl, log: (l) => logs2.push(l) });
  assert.deepEqual(d2, ["sites/www/home/old.abc.webp"]);
  assert.match(logs2.join("\n"), /kept 1 unnamed object\(s\) uploaded in the last 168 h/);
});

test("prune keeps both hashes of one name when a consumer's manifest still references the other (krizaka-internal#2652)", async () => {
  const manifest = { root: "sites", files: { "home/x.webp": "aaaaaaaaaa" } };
  const consumer = { root: "sites", files: { "home/x.webp": "bbbbbbbbbb" } };
  const listing = {
    "/site/": [],
    "/sites/": [{ ObjectName: "www", IsDirectory: true }],
    "/sites/www/": [{ ObjectName: "home", IsDirectory: true }],
    "/sites/www/home/": [
      { ObjectName: "x.aaaaaaaaaa.webp", IsDirectory: false, LastChanged: "2020-01-01T00:00:00" },
      { ObjectName: "x.bbbbbbbbbb.webp", IsDirectory: false, LastChanged: "2020-01-01T00:00:00" },
      { ObjectName: "x.cccccccccc.webp", IsDirectory: false, LastChanged: "2020-01-01T00:00:00" },
    ],
  };
  const fetchImpl = async (url) => {
    const key = Object.keys(listing).find((k) => url.endsWith(k));
    return { ok: true, status: 200, json: async () => (key ? listing[key] : []) };
  };
  const now = Date.parse("2026-12-01T00:00:00Z");
  const withConsumer = await prune({ cfg, manifest, consumers: [consumer], now, fetchImpl, log: () => {} });
  assert.deepEqual(withConsumer, ["sites/www/home/x.cccccccccc.webp"]);
  // The failure planted: without the consumer's manifest the same object would be listed.
  const without = await prune({ cfg, manifest, now, fetchImpl, log: () => {} });
  assert.ok(without.includes("sites/www/home/x.bbbbbbbbbb.webp"));
});

test("prune --yes refuses to run without the consumers' manifests", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cdn-assets-"));
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push(init.method ?? "GET");
    return { ok: true, status: 200, json: async () => [] };
  };
  await assert.rejects(
    main(["prune", "--yes"], { env, fetchImpl, log: () => {}, manifestFile: join(dir, "m.json") }),
    /refuses to delete without the manifests of the other consumers/,
  );
  assert.deepEqual(calls, []);
});

test("two files of the same name in different folders keep two entries", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cdn-assets-"));
  mkdirSync(join(dir, "web"));
  mkdirSync(join(dir, "web480"));
  writeFileSync(join(dir, "web", "cover.webp"), "big");
  writeFileSync(join(dir, "web480", "cover.webp"), "small");
  const manifestFile = join(dir, "cdn-manifest.json");
  const opts = { env, fetchImpl: recorder().fetchImpl, log: () => {}, manifestFile, openManifestPr: async () => "pr" };
  await main(["upload", join(dir, "web"), "--to", "home/blog/cover"], opts);
  await main(["upload", join(dir, "web480"), "--to", "home/blog/cover-480"], opts);
  const { files } = readManifest(manifestFile);
  assert.deepEqual(files, {
    "home/blog/cover-480/cover.webp": hashOf("small"),
    "home/blog/cover/cover.webp": hashOf("big"),
  });
});

/** A fake `run`: records every command and its folder, in the worktree `root` on `branch`, whose open pull requests are `open`. */
function openerRun({ open = [], branch = "wip/x", root = "/repo", tmp = "/scratch" } = {}) {
  const calls = [];
  const folders = [];
  const answers = {
    "git rev-parse --abbrev-ref": branch,
    "git rev-parse --show-toplevel": root,
    "kz-config tools": "/tools",
    "kz-config tmp": tmp,
  };
  const run = (cmd, args, options) => {
    calls.push([cmd, ...args]);
    folders.push(options?.cwd);
    const known = answers[[cmd, ...args].slice(0, 3).join(" ")];
    return cmd === "gh" ? JSON.stringify(open) : `${known ?? "https://github.com/krizaka/krizaka-com/pull/9"}\n`;
  };
  return { calls, folders, run };
}

const openerArgs = {
  manifestFile: "/repo/lib/cdn-manifest.json",
  registryFile: "/repo/lib/assets.json",
  files: ["a.mp4"],
  closes: "8142",
  bodyFile: "/bodies/pr.md",
  log: () => {},
};

test("the manifest PR commits the asset registry with the manifest (krizaka-internal#4482)", async () => {
  const { calls, run } = openerRun();
  await openManifestPrWithTools({ ...openerArgs, run });
  assert.deepEqual(
    calls.find((c) => c[0] === "git" && c[1] === "add"),
    ["git", "add", "--", "/repo/lib/cdn-manifest.json", "/repo/lib/assets.json"],
  );
});

test("the manifest PR is opened through kg and closes the upload's ticket", async () => {
  const { calls, folders, run } = openerRun();
  const url = await openManifestPrWithTools({ ...openerArgs, run });
  assert.equal(url, "https://github.com/krizaka/krizaka-com/pull/9");
  assert.deepEqual(calls.at(-1), [
    "/tools/kg",
    "pr",
    "open",
    "--repo",
    "krizaka-com",
    "--head",
    "wip/x",
    "--title",
    "chore(cdn): record uploaded files in the manifest",
    "--lane",
    "platform",
    "--closes",
    "8142",
    "--body-file",
    "/bodies/pr.md",
  ]);
  assert.equal(
    folders.at(-1),
    "/repo",
    "kg runs at the root of the worktree: its format step and body rule start there",
  );
});

test("the manifest commit joins the branch's open PR through kg", async () => {
  const { calls, run } = openerRun({ open: [{ url: "https://github.com/krizaka/krizaka-com/pull/7" }] });
  const url = await openManifestPrWithTools({ ...openerArgs, run });
  assert.equal(url, "https://github.com/krizaka/krizaka-com/pull/7");
  assert.deepEqual(calls.at(-1), [
    "/tools/kg",
    "pr",
    "push",
    "--repo",
    "krizaka-com",
    "--cause",
    "other",
    "--detail",
    "1 uploaded file(s) recorded in the manifest",
  ]);
});

/** A worktree and a teams' scratch folder, each with a body; `outside` is a body `kg pr open` refuses. */
function bodies() {
  const base = mkdtempSync(join(tmpdir(), "cdn-assets-pr-"));
  const [root, tmp] = [join(base, "worktree"), join(base, "tmp")];
  const files = {
    inside: join(root, "pr.md"),
    teams: join(tmp, "teams", "cto", "pr.md"),
    outside: join(base, "pr.md"),
    deep: join(root, "a", "b", "c", "d", "pr.md"),
  };
  for (const file of Object.values(files)) {
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, "the body");
  }
  return { root, tmp, files };
}

test("an upload whose PR could not open is refused before anything is sent", async () => {
  const dir = fixture();
  const { root, tmp, files } = bodies();
  for (const [flags, refusal, branch] of [
    [["--body-file", files.inside], /upload needs --closes <issue>/],
    [["--closes", "soon", "--body-file", files.inside], /upload needs --closes <issue>/],
    [["--closes", "8142"], /upload needs --body-file <file>/],
    [["--closes", "8142", "--body-file", join(root, "absent.md")], /upload needs --body-file <file>/],
    [["--closes", "8142", "--body-file", files.outside], /kg pr open refuses it elsewhere/],
    [["--closes", "8142", "--body-file", files.deep], /kg pr open refuses it elsewhere/],
    [["--closes", "8142", "--body-file", files.inside], /on main: work in a worktree branch/, "main"],
  ]) {
    const { calls, fetchImpl } = recorder();
    const { run } = openerRun({ root, tmp, branch });
    await assert.rejects(
      main(["upload", join(dir, "tour"), "--to", "products/kridoc/home", ...flags], {
        env,
        fetchImpl,
        log: () => {},
        manifestFile: join(dir, "cdn-manifest.json"),
        checkManifestPr: (arg) => checkManifestPrWithTools({ ...arg, run }),
      }),
      refusal,
    );
    assert.equal(calls.length, 0, "no request left");
  }
});

test("a body in the worktree or the teams' scratch folder is accepted, and an open PR needs none", () => {
  const { root, tmp, files } = bodies();
  const manifestFile = join(root, "lib", "cdn-manifest.json");
  const { run } = openerRun({ root, tmp });
  for (const bodyFile of [files.inside, files.teams]) {
    const pr = checkManifestPrWithTools({ closes: "8142", bodyFile, manifestFile, run });
    assert.deepEqual(pr, { closes: "8142", bodyFile: realpathSync(bodyFile) });
  }
  const withPr = openerRun({ root, tmp, open: [{ url: "https://github.com/krizaka/krizaka-com/pull/7" }] });
  assert.deepEqual(checkManifestPrWithTools({ manifestFile, run: withPr.run }), {});
});

test("the manifest holds the 48 recordings of Kridoc's home", () => {
  const names = Object.keys(readManifest().files).filter((f) => f.startsWith("products/kridoc/home/"));
  const expected = ["arrive", "due"].flatMap((clip) =>
    ["phone", "wide"].flatMap((width) =>
      ["dark", "light"].flatMap((theme) =>
        ["en", "fr"].flatMap((locale) =>
          ["-poster.jpg", ".mp4", ".webm"].map(
            (end) => `products/kridoc/home/kridoc-web-${clip}-${width}-${theme}-${locale}${end}`,
          ),
        ),
      ),
    ),
  );
  assert.equal(expected.length, 48);
  assert.deepEqual(names.sort(), expected.sort());
});

test("the manifest holds the three pictures Sovkora's home was missing", () => {
  const { files } = readManifest();
  for (const name of ["gallery/lamp", "mobile/studio-result-light", "mobile/studio-result-dark"]) {
    assert.match(files[`products/sovkora/${name}.jpg`] ?? "", /^[0-9a-f]{10}$/, name);
  }
});

test("the manifest holds the silent loops of Sovkora's home, each with its poster (krizaka-internal#8608)", () => {
  const { files } = readManifest();
  for (const film of ["la-meme-scene", "karine", "jules", "tous-dehors", "flamant"]) {
    for (const end of [".mp4", ".webm", "-poster.webp"]) {
      assert.match(files[`products/sovkora/films/loop-${film}${end}`] ?? "", /^[0-9a-f]{10}$/, `${film}${end}`);
    }
  }
});

test("the manifest holds the screens of Sovkora's cinematic pack, for a desktop and for a phone (krizaka-internal#8616)", () => {
  const { files } = readManifest();
  for (const screen of ["cinematic-view", "cinematic-export"]) {
    for (const end of ["-wide-fr.webp", "-phone-fr.webp"]) {
      assert.match(files[`products/sovkora/home/${screen}${end}`] ?? "", /^[0-9a-f]{10}$/, `${screen}${end}`);
    }
  }
});

test("the manifest holds the films of Sovkora's home in 1920 pixels too, each with its poster (krizaka-internal#8616)", () => {
  const { files } = readManifest();
  const names = ["la-meme-scene", "karine", "jules", "tous-dehors", "flamant"].flatMap((film) =>
    [".mp4", ".webm", "-poster.webp"].map((end) => `products/sovkora/films/loop-${film}-1920${end}`),
  );
  assert.deepEqual(
    names.filter((name) => !/^[0-9a-f]{10}$/.test(files[name] ?? "")),
    [],
  );
});

/** The names of the manifest that hold no recorded file. */
const unrecorded = (names) => {
  const { files } = readManifest();
  return names.filter((name) => !/^[0-9a-f]{10}$/.test(files[`products/sovkora/films/${name}`] ?? ""));
};

test("the manifest holds the loops of Sovkora's home in the shape of a phone, each with its poster", () => {
  const names = ["la-meme-scene", "karine", "jules", "tous-dehors", "flamant"].flatMap((film) =>
    [".mp4", ".webm", "-poster.webp"].map((end) => `loop-${film}-phone${end}`),
  );
  assert.deepEqual(unrecorded(names), []);
});

test("the manifest holds the light copies of the films of Sovkora's home, each with its poster", () => {
  const scene = ["fr", "en"].flatMap((lang) =>
    ["9x16-720", "horizontal-1280"].map((size) => `la-meme-scene-${lang}-${size}`),
  );
  const names = [...scene, "tous-dehors-2-9x16-720"].flatMap((film) => [`${film}.mp4`, `${film}-poster.webp`]);
  assert.deepEqual(unrecorded(names), []);
});

test("the registry is rebuilt in its own process, never imported while the upload's top-level await is pending", () => {
  const calls = [];
  const file = writeSiteRegistry((cmd, args) => calls.push([cmd, args]));
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], process.execPath);
  assert.match(calls[0][1].at(-1), /scripts[\\/]assets-registry\.mjs$/);
  assert.match(file, /lib[\\/]assets\.json$/);
});
