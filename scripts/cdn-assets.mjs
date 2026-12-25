#!/usr/bin/env node
// The site's media (product tours, the gallery, the home backdrop) live on Bunny Storage, never in the repository.
//
//   node scripts/cdn-assets.mjs upload <file-or-dir> --to <path> --closes <issue> --body-file <file> [--env-file <path>] [--dry-run]
//   node scripts/cdn-assets.mjs check [--env-file <path>]
//   node scripts/cdn-assets.mjs prune [--env-file <path>] [--consumers <manifest>,<manifest>] [--yes]
//   node scripts/cdn-assets.mjs tree [--env-file <path>]
//   node scripts/cdn-assets.mjs readme [--env-file <path>]
//   node scripts/cdn-assets.mjs cors [--check] [--env-file <path>]
//
// `upload` sends each file to `site/<to>/<name>.<hash>.<ext>` — the hash is the first 10 hex of the file's SHA-256, so
// a URL never changes content and the CDN may cache it for good — then records `<to>/<name>.<ext>` → hash in
// lib/cdn-manifest.json, which lib/cdn.ts resolves at build. A file whose hash is already recorded is not sent again.
// `check` asks the pull zone for every recorded file (HEAD) and fails on anything but 200. `prune` lists `site/` on
// the storage zone and deletes the objects no manifest names any more (old versions) — a preview without --yes. "No
// manifest" means this one AND the one of every other branch (main, unmerged work): a file another branch still uses is kept.
// `tree` counts and weighs the zone by folder and lists what does not belong (docs: scripts/bunny-layout.mjs, AGENTS.md §5.2);
// `library` mirrors what site/ serves into the browsable folders (products/<product>/…, people/personas/…) under human names;
// `prune --retired` also removes the folders of a renamed product (RETIRED in bunny-layout.mjs) that no manifest of main names.
// `readme` publishes the layout as README.txt at the zone root, then purges it by URL (MEDIA_ACCOUNT_API_KEY, the Bunny account key).
// This script writes only in layout v2 (assertWritable): sites/, org/v1/films/, apps/ — and deletes legacy objects nothing names.
//
// Areas under site/ (PR captures are apart, under pr-assets/ — scripts/pr-assets.mjs; the basemap under maps/):
//   site/home/…      the home page (backdrop loops, the kit in a phone)
//   site/products/<product>/{tour,gallery,mobile}/…   recordings and images of a product's pages
//   site/docs/<product>/…                              media of the documentation pages
//   site/people/<product>/<person>-{256,512}.webp      the demo personas' portraits
//
// Credentials: the same as scripts/pr-assets.mjs (MEDIA_STORAGE_API_KEY, MEDIA_STORAGE_ZONE, MEDIA_STORAGE_ENDPOINT,
// MEDIA_CDN_HOSTNAME), from the environment or --env-file — never printed. `check` only needs the pull zone,
// which defaults to the one the site reads (lib/cdn.ts). No dependency: Node ≥ 20.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import {
  FOREIGN_WRITERS,
  FOREIGN_WRITERS_V2,
  LAYOUT_README,
  README_NAME,
  RETIRED,
  SITE_AREA_NAMES,
  assertWritable,
  layoutHelp,
  libraryPath,
  manifestObject,
  placement,
  targetOf,
} from "./bunny-layout.mjs";
import { applyCors, checkCors } from "./bunny-cors.mjs";
import { contentTypeFor, listFiles, loadConfig, parseArgs, parseEnvFile } from "./pr-assets.mjs";
import { runAsMain } from "./run-main.mjs";
import { trimEnd } from "./trim-end.mjs";

/** The manifest root of layout v2 (ADR-014): entries resolve under sites/, org/v1/films/ and apps/ (manifestObject). "site" is the legacy root. */
export const ROOT = "sites";
export const LEGACY_ROOT = "site";
export const DEFAULT_PULL_ZONE = "krizaka-assets.b-cdn.net";
export const MANIFEST = resolve(dirname(fileURLToPath(import.meta.url)), "../lib/cdn-manifest.json");

/** The first 10 hex of the SHA-256: enough to tell two versions apart, short enough to read. */
export const hashOf = (buf) => createHash("sha256").update(buf).digest("hex").slice(0, 10);

/** `products/folioviv/tour/hero-en.mp4` + `3f2a…` → `products/folioviv/tour/hero-en.3f2a….mp4`. */
export function versioned(path, hash) {
  const dot = path.lastIndexOf(".");
  if (dot <= path.lastIndexOf("/")) throw new Error(`${path} has no extension`);
  return `${path.slice(0, dot)}.${hash}${path.slice(dot)}`;
}

/** A logical path: lower-case segments of letters, digits, `-` and `_`, an extension. */
export function logicalPath(value, name = "to") {
  const p = trimEnd(
    String(value ?? "")
      .trim()
      .replace(/^\/+/, ""),
    "/",
  );
  if (!/^[a-z0-9_-]+(\/[a-z0-9_-]+)*(\.[a-z0-9]+)?$/.test(p))
    throw new Error(`--${name} "${value}" is not a path like products/folioviv/tour`);
  const area = p.split("/")[0];
  if (!SITE_AREA_NAMES.includes(area))
    throw new Error(`--${name} "${value}": "${area}" is not an area of site/ (${SITE_AREA_NAMES.join(", ")})`);
  return p;
}

export function readManifest(file = MANIFEST) {
  try {
    const m = JSON.parse(readFileSync(file, "utf8"));
    return { root: m.root ?? ROOT, files: { ...m.files } };
  } catch (err) {
    if (err.code === "ENOENT") return { root: ROOT, files: {} };
    throw err;
  }
}

export function writeManifest(manifest, file = MANIFEST) {
  const files = Object.fromEntries(Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(file, `${JSON.stringify({ root: manifest.root, files }, null, 2)}\n`);
}

/** The object of a manifest entry: layout v2 for this manifest, the legacy site/ path for an old branch's. */
export const objectPath = (root, path, hash) => manifestObject(root, path, hash, versioned);
const enc = (p) => p.split("/").map(encodeURIComponent).join("/");
const storageUrl = (cfg, p) => `https://${cfg.endpoint}/${encodeURIComponent(cfg.zone)}/${enc(p)}`;
const cdnUrl = (cfg, p) => `https://${cfg.pullZone}/${enc(p)}`;

/** The files of <src> (a file, or a directory walked recursively) with their logical path under <to>. */
export function plan(src, to) {
  const target = logicalPath(to);
  const abs = resolve(src);
  const files = statSync(abs).isDirectory()
    ? listFiles(abs).map((f) => ({ path: f.path, logical: `${target}/${f.rel}` }))
    : [{ path: abs, logical: `${target}/${basename(abs)}` }];
  for (const f of files) logicalPath(f.logical, "to (file)");
  return files;
}

export async function upload({
  src,
  to,
  cfg,
  manifest,
  dryRun = false,
  fetchImpl = globalThis.fetch,
  log = console.log,
}) {
  const out = [];
  for (const f of plan(src, to)) {
    const body = readFileSync(f.path);
    const hash = hashOf(body);
    const path = assertWritable(objectPath(manifest.root, f.logical, hash));
    const same = manifest.files[f.logical] === hash;
    if (!same && !dryRun) {
      const res = await fetchImpl(storageUrl(cfg, path), {
        method: "PUT",
        headers: {
          AccessKey: cfg.apiKey,
          "Content-Type": contentTypeFor(f.logical),
          Checksum: createHash("sha256").update(body).digest("hex").toUpperCase(),
        },
        body,
      });
      if (!res.ok) throw new Error(`upload of ${f.logical} failed: HTTP ${res.status}`);
    }
    if (!dryRun) manifest.files[f.logical] = hash;
    const pending = dryRun ? "would send" : "sent";
    const state = same ? "unchanged" : pending;
    log(`${state.padEnd(10)} ${(body.length / 1024).toFixed(0).padStart(6)} kB  ${cdnUrl(cfg, path)}`);
    out.push({ ...f, hash, path, url: cdnUrl(cfg, path), size: body.length, changed: !same, sent: !same && !dryRun });
  }
  return out;
}

/** HEAD every recorded file on the pull zone; returns the ones that do not answer 200. */
export async function check({ cfg, manifest, fetchImpl = globalThis.fetch, log = console.log }) {
  const failed = [];
  const entries = Object.entries(manifest.files);
  for (let i = 0; i < entries.length; i += 8) {
    await Promise.all(
      entries.slice(i, i + 8).map(async ([logical, hash]) => {
        const url = cdnUrl(cfg, objectPath(manifest.root, logical, hash));
        const res = await fetchImpl(url, { method: "HEAD" });
        if (res.status !== 200) failed.push({ url, status: res.status });
      }),
    );
  }
  log(`${entries.length - failed.length}/${entries.length} file(s) served by ${cfg.pullZone}`);
  for (const f of failed) log(`  HTTP ${f.status}  ${f.url}`);
  return failed;
}

/** Every object under <dir> on the storage zone (Bunny's listing API: a JSON array per directory). */
async function listObjects(cfg, dir, fetchImpl) {
  const res = await fetchImpl(`${storageUrl(cfg, dir)}/`, {
    headers: { AccessKey: cfg.apiKey, Accept: "application/json" },
  });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`listing of ${dir}/ failed: HTTP ${res.status}`);
  const out = [];
  for (const item of await res.json()) {
    const p = `${dir}/${item.ObjectName}`;
    if (item.IsDirectory) out.push(...(await listObjects(cfg, p, fetchImpl)));
    else
      out.push({ path: p, changed: item.LastChanged ? Date.parse(`${item.LastChanged}Z`) : 0, size: item.Length ?? 0 });
  }
  return out;
}

/** The hashed object paths still named by work outside this checkout's manifest, so a file used by unmerged work is never
    pruned: the manifest of every branch not yet merged into origin/main (plus origin/main itself) and the working copy of
    every git worktree (uncommitted uploads). Merged branches are history, not a reason to keep. Outside git: nothing. */
export function otherBranchPaths(manifestFile = MANIFEST, run = execFileSync) {
  return new Set(branchHolders(manifestFile, run).keys());
}

/** Same walk as otherBranchPaths, but each object path maps to the refs and worktrees that list it (to name them). */
export function branchHolders(manifestFile = MANIFEST, run = execFileSync) {
  const keep = new Map();
  let holder = "";
  const add = (m) => {
    for (const [l, h] of Object.entries(m.files ?? {})) {
      const p = objectPath(m.root ?? ROOT, l, h);
      keep.set(p, [...(keep.get(p) ?? []), holder]);
    }
  };
  try {
    const cwd = dirname(manifestFile);
    const git = (...args) => run("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const rel = git("ls-files", "--full-name", manifestFile).trim() || "lib/cdn-manifest.json";
    const base = "origin/main";
    const unmerged = git("for-each-ref", `--no-merged=${base}`, "--format=%(refname)", "refs/heads", "refs/remotes")
      .split("\n")
      .filter(Boolean);
    for (const ref of [base, ...unmerged]) {
      holder = ref.replace(/^refs\/(heads|remotes)\//, "");
      try {
        add(JSON.parse(git("show", `${ref}:${rel}`)));
      } catch {
        /* a branch without a manifest */
      }
    }
    // The working copy of a worktree counts when its branch is unmerged or its manifest has uncommitted changes
    // (an upload not yet committed); a worktree left on a merged branch is history.
    for (const block of git("worktree", "list", "--porcelain").split("\n\n")) {
      const dir = /^worktree (.+)$/m.exec(block)?.[1];
      const branch = /^branch (.+)$/m.exec(block)?.[1];
      if (!dir) continue;
      holder = `worktree ${dir}`;
      try {
        const dirty = run("git", ["status", "--porcelain", "--", rel], { cwd: dir, encoding: "utf8" }).trim() !== "";
        if (dirty || !branch || unmerged.includes(branch)) add(JSON.parse(readFileSync(join(dir, rel), "utf8")));
      } catch {
        /* a worktree without a manifest */
      }
    }
  } catch {
    /* not a git checkout */
  }
  return keep;
}

/** Objects younger than this are left alone: another session may have uploaded them and not yet merged its manifest
    (krizaka-internal#4473: an upload's manifest commit twice stayed on a local branch for a day). */
export const PRUNE_MIN_AGE_MS = 7 * 24 * 3600 * 1000;
/** Legacy purge-unused keeps its 24 h. */
export const MIN_AGE_MS = 24 * 3600 * 1000;

/** Say what prune keeps because it is recent: unnamed objects, and objects only a local branch or worktree lists (named). */
function logRecent({ all, unnamed, named, extraKeep, holders, minAgeMs, now, log }) {
  const isRecent = (o) => o.changed && now - o.changed < minAgeMs;
  const recentObjs = unnamed.filter(isRecent);
  if (recentObjs.length) {
    log(
      `kept ${recentObjs.length} unnamed object(s) uploaded in the last ${minAgeMs / 3600000} h (another session may still be merging its manifest)`,
    );
    for (const o of recentObjs) {
      log(`  kept  ${o.path}  (not in the merged manifest)`);
    }
  }
  for (const o of all.filter((x) => isRecent(x) && !named.has(x.path) && extraKeep.has(x.path))) {
    log(
      `  kept  ${o.path}  (not in the merged manifest; held by ${(holders.get(o.path) ?? ["unmerged work"]).join(", ")})`,
    );
  }
}

/** The object paths named by consumers' manifests (`{ root, files }`); a name may carry several hashes (a list), each is kept. */
export function consumerPaths(consumers) {
  const out = new Set();
  const entries = consumers.flatMap((m) =>
    Object.entries(m.files ?? {}).flatMap(([logical, hashes]) =>
      [hashes].flat().map((hash) => ({ root: m.root ?? ROOT, logical, hash })),
    ),
  );
  for (const { root, logical, hash } of entries) {
    out.add(objectPath(root, logical, hash));
    out.add(objectPath(LEGACY_ROOT, logical, hash));
  }
  return out;
}

export async function prune({
  cfg,
  manifest,
  yes = false,
  retired = false,
  extraKeep = new Set(),
  holders = new Map(),
  consumers = [],
  minAgeMs = PRUNE_MIN_AGE_MS,
  now = Date.now(),
  fetchImpl = globalThis.fetch,
  log = console.log,
}) {
  const entries = Object.entries(manifest.files);
  const named = entries.map(([l, h]) => objectPath(manifest.root, l, h));
  // Until the release that reads layout v2 is live (krizaka-com#450), the legacy copy of every current entry serves too.
  const legacyNamed = entries.map(([l, h]) => objectPath(LEGACY_ROOT, l, h));
  // Every consumer's manifest (krizaka-blog media.json, the products' sites) names its hashes, even when they differ from ours
  // for the same name: each hash it references stays (krizaka-internal#2652).
  const consumed = consumerPaths(consumers);
  for (const p of consumed) {
    holders.set(p, [...(holders.get(p) ?? []), "a consumer manifest"]);
  }
  const keep = new Set([...named, ...legacyNamed, ...extraKeep, ...consumed]);
  for (const t of [...keep].map(targetOf)) {
    if (t) keep.add(t);
  }
  // The folders this manifest writes: site/ (legacy) and the v2 folders its entries land in.
  const v2 = named
    .filter((p) => !p.startsWith(`${LEGACY_ROOT}/`))
    .map((p) =>
      p
        .split("/")
        .slice(0, p.startsWith("org/") ? 3 : 2)
        .join("/"),
    );
  const dirs = [...new Set([LEGACY_ROOT, ...v2])].sort((a, b) => a.localeCompare(b));
  const all = [];
  for (const d of dirs) all.push(...(await listObjects(cfg, d, fetchImpl)));
  const foreign = (p) => [...FOREIGN_WRITERS, ...FOREIGN_WRITERS_V2].some((prefix) => p.startsWith(prefix));
  // --retired: only the folders of a renamed product (RETIRED), named by no manifest of main — work on old branches that predates the rename does not keep them.
  const unnamed = retired
    ? all.filter((o) => RETIRED.some((re) => re.test(o.path)) && !legacyNamed.includes(o.path) && !consumed.has(o.path))
    : all.filter((o) => !keep.has(o.path) && !foreign(o.path));
  const stale = unnamed.filter((o) => !o.changed || now - o.changed >= minAgeMs).map((o) => o.path);
  logRecent({ all, unnamed, named: new Set([...named, ...legacyNamed]), extraKeep, holders, minAgeMs, now, log });
  for (const p of stale) {
    if (!dirs.some((d) => p.startsWith(`${d}/`))) throw new Error(`${p} is outside the folders this manifest writes`);
    if (yes) await remove(cfg, p, fetchImpl);
    log(`${yes ? "deleted" : "would delete"}  ${p}`);
  }
  log(`${stale.length} stale object(s) under ${dirs.join(", ")}${yes ? "" : " — run again with --yes to delete them"}`);
  return stale;
}

async function remove(cfg, p, fetchImpl) {
  const res = await fetchImpl(storageUrl(cfg, p), { method: "DELETE", headers: { AccessKey: cfg.apiKey } });
  if (!res.ok) throw new Error(`deletion of ${p} failed: HTTP ${res.status}`);
}

/**
 * What still names an object outside layout v2: `urls` (paths after the pull zone's host, found in the org's code on main,
 * the latest npm tarballs, the live pages and every branch's manifest), `hex` (10-hex content hashes found there: a file
 * whose hash is named is used, wherever its folder is built) and `prefixes` (folders whose names are built in code,
 * e.g. `brand/`). Read from <dir>/ref-urls.txt, ref-hex10.txt and ref-prefixes.txt, one per line.
 */
export function readRefs(dir) {
  const lines = (f) => {
    try {
      return readFileSync(join(dir, f), "utf8")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
    } catch (err) {
      if (err.code === "ENOENT") return [];
      throw err;
    }
  };
  return {
    urls: new Set(lines("ref-urls.txt")),
    hex: new Set(lines("ref-hex10.txt")),
    prefixes: lines("ref-prefixes.txt"),
  };
}

/** True when something still names <path>: its URL, a folder URL above it, a built prefix, or its content hash. */
export function isNamed(path, refs) {
  if (refs.urls.has(path) || refs.prefixes.some((p) => path.startsWith(p))) return true;
  const hash = /\.([0-9a-f]{10})\.[a-z0-9]+$/.exec(path)?.[1];
  if (hash && refs.hex.has(hash)) return true;
  for (let i = path.lastIndexOf("/"); i > 0; i = path.lastIndexOf("/", i - 1))
    if (refs.urls.has(path.slice(0, i + 1))) return true;
  return false;
}

/** The objects outside layout v2 (legacy or misplaced) that nothing names and are older than `minAgeMs`: what purge-unused deletes. */
export function unusedLegacy(objects, refs, { now = Date.now(), minAgeMs = MIN_AGE_MS } = {}) {
  return objects.filter(
    (o) =>
      placement(o.path).state !== "ok" &&
      o.path !== README_NAME &&
      !isNamed(o.path, refs) &&
      (!o.changed || now - o.changed >= minAgeMs),
  );
}

/**
 * Deletes the objects outside layout v2 that nothing names (`unusedLegacy`) — a preview without `yes`. With `backup`, each
 * non-empty object is downloaded there first (same relative path) and the deletion stops if a download fails. A target
 * object (org/, sites/, apps/, pr-assets/) is never deleted by this command.
 */
export async function purgeUnused({
  cfg,
  refs,
  yes = false,
  backup,
  minAgeMs = MIN_AGE_MS,
  now = Date.now(),
  fetchImpl = globalThis.fetch,
  log = console.log,
  objects,
}) {
  objects ??= await listZone(cfg, fetchImpl);
  const unused = unusedLegacy(objects, refs, { now, minAgeMs });
  const bytes = unused.reduce((a, o) => a + o.size, 0);
  log(
    `${unused.length} unused object(s) outside layout v2, ${(bytes / 1048576).toFixed(1)} MB${yes ? "" : " — a preview: run again with --yes"}`,
  );
  for (const o of unused) {
    if (placement(o.path).state === "ok") throw new Error(`${o.path} is in the target layout: never purged`);
    if (yes && backup && o.size > 0) {
      const res = await fetchImpl(storageUrl(cfg, o.path), { headers: { AccessKey: cfg.apiKey } });
      if (!res.ok) throw new Error(`backup of ${o.path} failed: HTTP ${res.status}`);
      const file = join(backup, o.path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    }
    if (yes) await remove(cfg, o.path, fetchImpl);
    log(`${yes ? "deleted" : "would delete"}  ${(o.size / 1024).toFixed(0).padStart(7)} kB  ${o.path}`);
  }
  return unused;
}

/** The newest object of each library path: `Map<libraryPath, object>` (the hashed copies of one logical name collapse). */
function newestByTarget(site) {
  const newest = new Map();
  for (const o of site) {
    const logical = o.path.slice(ROOT.length + 1).replace(/\.[0-9a-f]{10}(\.[a-z0-9]+)$/, "$1");
    const target = libraryPath(logical);
    if (!target) continue;
    const prev = newest.get(target);
    if (!prev || o.changed > prev.changed) newest.set(target, o);
  }
  return newest;
}

/** What the library already holds: `Map<path, size>`. */
async function libraryObjects(cfg, fetchImpl) {
  const existing = new Map();
  for (const top of ["products", "people/personas"]) {
    for (const o of await listObjects(cfg, top, fetchImpl)) existing.set(o.path, o.size);
  }
  return existing;
}

/**
 * Mirrors what site/ serves into the browsable library (products/<product>/…, people/personas/…) under human names:
 * the newest hashed file of each logical name is copied (downloaded from the pull zone, sent to its library path) unless
 * the library already holds a file of the same size. Nothing under site/ is touched.
 */
export async function library({ cfg, dryRun = false, fetchImpl = globalThis.fetch, log = console.log }) {
  const site = await listObjects(cfg, ROOT, fetchImpl);
  const newest = newestByTarget(site);
  const existing = await libraryObjects(cfg, fetchImpl);
  let sent = 0;
  for (const [target, o] of [...newest].sort(([a], [b]) => a.localeCompare(b))) {
    if (existing.get(target) === o.size) continue;
    log(`${dryRun ? "would copy" : "copy"}  ${o.path}  →  ${target}`);
    if (dryRun) continue;
    const src = await fetchImpl(cdnUrl(cfg, o.path));
    if (!src.ok) throw new Error(`download of ${o.path} failed: HTTP ${src.status}`);
    const body = Buffer.from(await src.arrayBuffer());
    const res = await fetchImpl(storageUrl(cfg, target), {
      method: "PUT",
      headers: { AccessKey: cfg.apiKey, "Content-Type": contentTypeFor(target) },
      body,
    });
    if (!res.ok) throw new Error(`upload of ${target} failed: HTTP ${res.status}`);
    sent++;
  }
  const toCopy = [...newest].filter(([t, o]) => existing.get(t) !== o.size).length;
  log(`${newest.size} library file(s), ${dryRun ? "to copy" : "copied"}: ${dryRun ? toCopy : sent}`);
  return newest;
}

/** The whole zone (or the folder <from>, e.g. "brand/"), listed: [{ path, size }]. Shared with scripts/bunny-tree.mjs. */
export async function listZone(cfg, fetchImpl = globalThis.fetch, from = "") {
  const out = [];
  const walk = async (dir) => {
    const res = await fetchImpl(`${storageUrl(cfg, dir).replace(/\/$/, "")}/`, {
      headers: { AccessKey: cfg.apiKey, Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`listing of ${dir || "/"} failed: HTTP ${res.status}`);
    for (const item of await res.json()) {
      const p = `${dir}${item.ObjectName}`;
      if (item.IsDirectory) await walk(`${p}/`);
      else
        out.push({
          path: p,
          size: item.Length ?? 0,
          changed: item.LastChanged ? Date.parse(`${item.LastChanged}Z`) : 0,
        });
    }
  };
  await walk(from);
  return out;
}

/** Counts and weight per folder (two levels under site/ and maps/, the repository and topic under pr-assets/), then the
    audit (ADR-014): every object is `ok` (target layout), `legacy` (an old root, still served, with its target) or
    `misplaced`. Misplaced objects are listed one by one; legacy ones per folder. */
export async function tree({ cfg, fetchImpl = globalThis.fetch, log = console.log, objects }) {
  objects ??= await listZone(cfg, fetchImpl);
  logFolders(objects, log);
  const placed = objects.map((o) => ({ ...o, ...placement(o.path) }));
  const legacy = placed.filter((o) => o.state === "legacy");
  const bad = placed.filter((o) => o.state === "misplaced");
  if (legacy.length) log(`\n${legacy.length} legacy object(s), still served until their writer switches (ADR-014):`);
  for (const [key, n] of legacyGroups(legacy)) log(`  LEGACY  ${String(n).padStart(5)}  ${key}`);
  for (const b of bad) log(`  MISPLACED  ${b.path} — ${b.why}`);
  log(bad.length ? `${bad.length} object(s) outside the layout` : "every object follows the layout (target or legacy)");
  return { objects, misplaced: bad, legacy };
}

/** How many folders of <path> a row of the tree shows. */
function rowDepth(path) {
  if (path === README_NAME) return 1;
  return ["people/", "products/", "brand/"].some((p) => path.startsWith(p)) ? 2 : 3;
}

/** The count and weight per folder, then the total. */
function logFolders(objects, log) {
  const rows = new Map();
  for (const o of objects) {
    const parts = o.path.split("/");
    const key = parts.slice(0, Math.min(rowDepth(o.path), parts.length - 1) || 1).join("/");
    const r = rows.get(key) ?? { n: 0, bytes: 0 };
    r.n++;
    r.bytes += o.size;
    rows.set(key, r);
  }
  for (const [key, r] of [...rows].sort(([a], [b]) => a.localeCompare(b)))
    log(`${key.padEnd(64)} ${String(r.n).padStart(5)}  ${(r.bytes / 1048576).toFixed(1).padStart(8)} MB`);
  const total = objects.reduce((a, o) => a + o.size, 0);
  log(`\n${objects.length} object(s), ${(total / 1048576).toFixed(0)} MB`);
}

/** The folder a target lands in: `org/v1/<part>/`, `sites/<site>/<kind>/`, `apps/<app>/<kind>/`. */
const targetFolder = (target) => `${target.split("/").slice(0, 3).join("/")}/`;

/** Legacy objects counted per « old folder → target folder (or why none) », sorted. */
function legacyGroups(legacy) {
  const groups = new Map();
  for (const o of legacy) {
    const from = o.path.split("/").slice(0, 2).join("/");
    const key = `${from}/ → ${o.target ? targetFolder(o.target) : o.why}`;
    groups.set(key, (groups.get(key) ?? 0) + 1);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
}

/** What `migrate` copies: each legacy object with a target that does not already hold a file of its size. */
async function migrationPlan({ cfg, only, objects, fetchImpl }) {
  const sizes = new Map(objects.map((o) => [o.path, o.size]));
  const listed = new Set();
  const known = async (target) => {
    // The target's folder is listed once, when the listing did not cover it.
    const dir = targetFolder(target);
    if (sizes.has(target) || listed.has(dir)) return;
    listed.add(dir);
    for (const t of await listZone(cfg, fetchImpl, dir).catch(() => [])) sizes.set(t.path, t.size);
  };
  const todo = [];
  for (const o of objects) {
    const p = placement(o.path);
    if (!o.path.startsWith(only) || p.state !== "legacy" || !p.target) continue;
    await known(p.target);
    if (sizes.get(p.target) !== o.size)
      todo.push({ from: o.path, to: p.target, size: o.size, replaced: sizes.has(p.target) });
  }
  return todo;
}

/**
 * Copies every legacy object that has a target (ADR-014) to it: downloaded from the storage zone, sent to the target path,
 * skipped when the target already holds a file of the same size. Old paths are never touched (they keep serving). A
 * re-copied file that changes in place (not hashed) is purged on the pull zone. A preview without `yes`.
 */
export async function migrate({
  cfg,
  only = "",
  yes = false,
  accountKey,
  fetchImpl = globalThis.fetch,
  log = console.log,
  objects,
}) {
  objects ??= await listZone(cfg, fetchImpl, only);
  const todo = await migrationPlan({ cfg, only, objects, fetchImpl });
  const bytes = todo.reduce((a, t) => a + t.size, 0);
  log(
    `${todo.length} object(s) to copy, ${(bytes / 1048576).toFixed(1)} MB${yes ? "" : " — a preview: run again with --yes"}`,
  );
  if (!yes) {
    for (const t of todo.slice(0, 20)) log(`  would copy  ${t.from}  →  ${t.to}`);
    if (todo.length > 20) log(`  … and ${todo.length - 20} more`);
    return todo;
  }
  const purge = [];
  for (let i = 0; i < todo.length; i += 6) {
    await Promise.all(
      todo.slice(i, i + 6).map(async (t) => {
        const src = await fetchImpl(storageUrl(cfg, t.from), { headers: { AccessKey: cfg.apiKey } });
        if (!src.ok) throw new Error(`download of ${t.from} failed: HTTP ${src.status}`);
        const body = Buffer.from(await src.arrayBuffer());
        const res = await fetchImpl(storageUrl(cfg, t.to), {
          method: "PUT",
          headers: {
            AccessKey: cfg.apiKey,
            "Content-Type": contentTypeFor(t.to),
            Checksum: createHash("sha256").update(body).digest("hex").toUpperCase(),
          },
          body,
        });
        if (!res.ok) throw new Error(`upload of ${t.to} failed: HTTP ${res.status}`);
        if (t.replaced) purge.push(t.to);
      }),
    );
    log(`  copied ${Math.min(i + 6, todo.length)}/${todo.length}`);
  }
  if (purge.length) await purgeUnhashed({ cfg, paths: purge, accountKey, fetchImpl, log });
  return todo;
}

/** Publishes the layout as README.txt at the root of the zone — the only file allowed there. */
export async function publishReadme({ cfg, accountKey, fetchImpl = globalThis.fetch, log = console.log }) {
  const res = await fetchImpl(storageUrl(cfg, README_NAME), {
    method: "PUT",
    headers: { AccessKey: cfg.apiKey, "Content-Type": "text/plain; charset=utf-8" },
    body: LAYOUT_README,
  });
  if (!res.ok) throw new Error(`upload of ${README_NAME} failed: HTTP ${res.status}`);
  log(`${cdnUrl(cfg, README_NAME)} published`);
  await purgeUnhashed({ cfg, paths: [README_NAME], accountKey, fetchImpl, log });
}

/** A file that changes IN PLACE (the README, org/v1/org.json…) is served stale by the pull zone until purged: purge it by URL right
    after publishing it (Bunny `POST /purge?url=`, the ACCOUNT key). A hashed `site/` file never needs it. Without the key it says so. */
export async function purgeUnhashed({ cfg, paths, accountKey, fetchImpl = globalThis.fetch, log = console.log }) {
  if (!accountKey) {
    log("not purged: MEDIA_ACCOUNT_API_KEY is not set (the pull zone may serve the old file until its cache expires)");
    return false;
  }
  let ok = true;
  for (const p of paths) {
    const url = cdnUrl(cfg, p);
    const res = await fetchImpl(`https://api.bunny.net/purge?${new URLSearchParams({ url, async: "false" })}`, {
      method: "POST",
      headers: { AccessKey: accountKey },
    });
    log(res.ok ? `${url} purged` : `${url} NOT purged: HTTP ${res.status}`);
    ok &&= res.ok;
  }
  return ok;
}

const USAGE = `usage:
  node scripts/cdn-assets.mjs upload <file-or-dir> --to <path> --closes <issue> --body-file <file> [--env-file <path>] [--dry-run]
  node scripts/cdn-assets.mjs check [--env-file <path>]
  node scripts/cdn-assets.mjs prune [--env-file <path>] [--min-age <hours, default 168>] [--retired] [--consumers <manifest>,<manifest>] [--yes]
  node scripts/cdn-assets.mjs library [--env-file <path>] [--dry-run]   RETIRED (ADR-014): the human-name mirror is no longer written
  node scripts/cdn-assets.mjs tree [--env-file <path>] [--strict]   count/size per folder; fails on a misplaced object (and on a legacy one with --strict)
  node scripts/cdn-assets.mjs migrate [--only <prefix>] [--env-file <path>] [--yes]   copy the legacy objects to their target (ADR-014), old paths kept
  node scripts/cdn-assets.mjs purge-unused --refs <dir> [--backup <dir>] [--env-file <path>] [--yes]   delete what is outside layout v2 and named by nothing (refs: see readRefs)
  node scripts/cdn-assets.mjs cors [--check] [--env-file <path>]   the pull zone's CORS extension list (scripts/bunny-cors.mjs): apply it, or --check it read-only (exit 1 on drift)
  node scripts/cdn-assets.mjs readme [--env-file <path>]    publish the layout as README.txt at the zone root
${layoutHelp()}`;

/** krizaka-internal#4473: the manifest lines must reach a PR in the same command, or prune would delete live files. */
async function ensureManifestPr({ entries, manifestFile, registryFile, pr, log, open }) {
  if (!entries.some((e) => e.changed)) {
    return;
  }
  let url;
  try {
    url = await open({ manifestFile, registryFile, files: entries.map((e) => e.logical), ...pr, log });
  } catch (err) {
    throw new Error(
      `uploaded, but no manifest PR could be opened (${err.message}): the files are on the CDN, so open the PR of ${manifestFile} now with kg pr open`,
      {
        cause: err,
      },
    );
  }
  if (!url) {
    throw new Error(`uploaded, but no manifest PR was opened: commit and push ${manifestFile} now`);
  }
  log(`manifest PR: ${url}`);
}

/** `upload`: the command's run; returns the exit code. */
async function runUpload({
  args,
  target,
  merged,
  manifest,
  manifestFile,
  fetchImpl,
  log,
  openManifestPr,
  checkManifestPr = openManifestPr ? undefined : checkManifestPrWithTools,
  refreshRegistry,
}) {
  if (!target) throw new Error("upload needs a file or a directory");
  const pr = args.dryRun ? {} : checkManifestPr?.({ closes: args.closes, bodyFile: args.bodyFile, manifestFile });
  const cfg = loadConfig(merged, { requireKey: !args.dryRun });
  const entries = await upload({ src: target, to: args.to, cfg, manifest, dryRun: args.dryRun, fetchImpl, log });
  if (!args.dryRun) {
    const sent = entries.find((e) => e.sent);
    if (sent) {
      const res = await (fetchImpl ?? globalThis.fetch)(sent.url, { method: "HEAD" });
      if (!res.ok) throw new Error(`uploaded, but ${sent.url} answers HTTP ${res.status}: check the pull zone`);
    }
    writeManifest(manifest, manifestFile);
    // krizaka-internal#4482: lib/assets.json registers every file of the manifest; it follows in the same commit.
    const registryFile = await refreshRegistry?.();
    await ensureManifestPr({
      entries,
      manifestFile,
      registryFile,
      log,
      pr,
      open: openManifestPr ?? openManifestPrWithTools,
    });
  }
  const sentCount = entries.filter((e) => e.changed).length;
  const updated = args.dryRun ? "" : `; ${join("lib", basename(manifestFile))} updated`;
  log(`\n${entries.length} file(s), ${sentCount} ${args.dryRun ? "to send" : "sent"}${updated}`);
  return 0;
}

/** The branch of the manifest's worktree, its root folder and its open pull request, if it has one. */
function manifestBranch(manifestFile, run) {
  const git = (...a) => run("git", a, { cwd: dirname(manifestFile), encoding: "utf8" }).trim();
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  if (branch === "main" || branch === "HEAD") {
    throw new Error(`on ${branch}: work in a worktree branch`);
  }
  const listed = run(
    "gh",
    ["pr", "list", "--repo", "krizaka/krizaka-com", "--head", branch, "--state", "open", "--json", "url"],
    { encoding: "utf8" },
  );
  return { git, branch, root: git("rev-parse", "--show-toplevel"), openPr: JSON.parse(listed || "[]")[0]?.url };
}

// @fixed: how deep `kg pr open` looks for a body file under a folder it accepts (krizaka-agents core/body_file.py).
const BODY_DEPTH = 3;

/** Whether `kg pr open` would find `file` under `folder`. */
function holdsBody(folder, file) {
  if (!existsSync(folder)) {
    return false;
  }
  const parts = relative(realpathSync(folder), realpathSync(file)).split(sep);
  return parts[0] !== ".." && parts.length <= BODY_DEPTH + 1;
}

/**
 * What the manifest PR needs, asked before the first file is sent: a worktree branch and, unless the branch already has
 * an open PR, the ticket it closes and a body file where `kg pr open` accepts one (krizaka-internal#8142).
 */
export function checkManifestPrWithTools({ closes, bodyFile, manifestFile, run = execFileSync }) {
  const { root, openPr } = manifestBranch(manifestFile, run);
  if (openPr) {
    return {};
  }
  if (!/^[1-9]\d*$/.test(String(closes ?? ""))) {
    throw new Error("upload needs --closes <issue>: the ticket its manifest PR closes (nothing was sent)");
  }
  if (!bodyFile || !existsSync(bodyFile)) {
    throw new Error("upload needs --body-file <file>: the body of its manifest PR (nothing was sent)");
  }
  const teams = join(run("kz-config", ["tmp"], { encoding: "utf8" }).trim(), "teams");
  if (![root, teams].some((folder) => holdsBody(folder, bodyFile))) {
    throw new Error(
      `--body-file must be in ${root} or ${teams}, at most ${BODY_DEPTH} folders deep: kg pr open refuses it elsewhere (nothing was sent)`,
    );
  }
  return { closes: String(closes), bodyFile: realpathSync(bodyFile) };
}

/** The default opener: commit the manifest on the current branch, then `kg pr open` (or `kg pr push` when a PR is already open). */
export async function openManifestPrWithTools({
  manifestFile,
  registryFile,
  files,
  closes,
  bodyFile,
  log,
  run = execFileSync,
}) {
  const tools = run("kz-config", ["tools"], { encoding: "utf8" }).trim();
  const { git, branch, root, openPr } = manifestBranch(manifestFile, run);
  git("add", "--", manifestFile, ...(registryFile ? [registryFile] : []));
  git("commit", "-m", `chore(cdn): record ${files.length} uploaded file(s) in the manifest (krizaka-internal#4473)`);
  if (openPr) {
    const detail = `${files.length} uploaded file(s) recorded in the manifest`;
    run(join(tools, "kg"), ["pr", "push", "--repo", "krizaka-com", "--cause", "other", "--detail", detail], {
      cwd: root,
      stdio: "inherit",
    });
    return openPr;
  }
  const out = run(
    join(tools, "kg"),
    [
      "pr",
      "open",
      "--repo",
      "krizaka-com",
      "--head",
      branch,
      "--title",
      "chore(cdn): record uploaded files in the manifest",
      "--lane",
      "platform",
      "--closes",
      closes,
      "--body-file",
      bodyFile,
    ],
    { cwd: root, encoding: "utf8" },
  );
  log(out.trim());
  return /https:\/\/github\.com\/\S+\/pull\/\d+/.exec(out)?.[0];
}

/** `check`: the command's run; returns the exit code. */
async function runCheck({ merged, manifest, fetchImpl, log }) {
  const failed = await check({ cfg: loadConfig(merged, { requireKey: false }), manifest, fetchImpl, log });
  return failed.length ? 1 : 0;
}

/** `prune`: the command's run; returns the exit code. */
async function runPrune({ args, argv, merged, manifest, manifestFile, yes, fetchImpl, log }) {
  const consumers = String(args.consumers ?? "")
    .split(",")
    .filter(Boolean)
    .map((f) => readManifest(resolve(f)));
  if (yes && !consumers.length) {
    throw new Error(
      "prune --yes refuses to delete without the manifests of the other consumers (krizaka-blog media.json, the products' sites): pass --consumers <file>,<file> (krizaka-internal#2652)",
    );
  }
  await prune({
    consumers,
    cfg: loadConfig(merged),
    manifest,
    yes,
    retired: argv.includes("--retired"),
    minAgeMs: args.minAge === undefined ? PRUNE_MIN_AGE_MS : Number(args.minAge) * 3600000,
    extraKeep: otherBranchPaths(manifestFile),
    holders: branchHolders(manifestFile),
    fetchImpl,
    log,
  });
  return 0;
}

/** `library`: the command's run; returns the exit code. */
async function runLibrary({ log }) {
  log(
    "library is retired (ADR-014): the human-name mirror (products/, people/personas/) is no longer written; browse the tree (scripts/bunny-tree.mjs)",
  );
  return 1;
}

/** `tree`: the command's run; returns the exit code. */
async function runTree({ argv, merged, fetchImpl, log }) {
  const { misplaced: bad, legacy } = await tree({ cfg: loadConfig(merged), fetchImpl, log });
  return bad.length || (argv.includes("--strict") && legacy.length) ? 1 : 0;
}

/** `migrate`: the command's run; returns the exit code. */
async function runMigrate({ args, merged, yes, fetchImpl, log }) {
  await migrate({
    cfg: loadConfig(merged),
    only: args.only ?? "",
    yes,
    accountKey: merged.MEDIA_ACCOUNT_API_KEY,
    fetchImpl,
    log,
  });
  return 0;
}

/** `purge-unused`: the command's run; returns the exit code. */
async function runPurgeUnused({ args, merged, yes, fetchImpl, log }) {
  if (!args.refs) throw new Error("purge-unused needs --refs <dir> (ref-urls.txt, ref-hex10.txt, ref-prefixes.txt)");
  const refs = readRefs(args.refs);
  if (!refs.urls.size) throw new Error(`${args.refs}/ref-urls.txt is empty: refusing to purge without references`);
  await purgeUnused({
    cfg: loadConfig(merged),
    refs,
    yes,
    backup: args.backup,
    minAgeMs: args.minAge === undefined ? MIN_AGE_MS : Number(args.minAge) * 3600000,
    fetchImpl,
    log,
  });
  return 0;
}

/** `readme`: the command's run; returns the exit code. */
async function runReadme({ merged, fetchImpl, log }) {
  await publishReadme({ cfg: loadConfig(merged), accountKey: merged.MEDIA_ACCOUNT_API_KEY, fetchImpl, log });
  return 0;
}

/** `cors`: apply the CORS extension list to the pull zone, or `--check` it (read-only); returns the exit code. */
async function runCors({ argv, merged, fetchImpl, log }) {
  const accountKey = merged.MEDIA_ACCOUNT_API_KEY;
  if (!accountKey) {
    throw new Error("cors needs MEDIA_ACCOUNT_API_KEY (the Bunny account key)");
  }
  const opts = { pullZoneHost: merged.MEDIA_CDN_HOSTNAME, accountKey, fetchImpl: fetchImpl ?? globalThis.fetch, log };
  if (argv.includes("--check")) {
    return (await checkCors(opts)).ok ? 0 : 1;
  }
  await applyCors(opts);
  return 0;
}

const COMMANDS = {
  cors: runCors,
  upload: runUpload,
  check: runCheck,
  prune: runPrune,
  library: runLibrary,
  tree: runTree,
  migrate: runMigrate,
  "purge-unused": runPurgeUnused,
  readme: runReadme,
};

/** The site's registry (scripts/assets-registry.mjs), rebuilt from the manifest just written. It runs in its own process:
    the registry library imports this module, and importing it from here while this file's top-level await is pending never settles. */
export function writeSiteRegistry(run = execFileSync) {
  const script = resolve(dirname(fileURLToPath(import.meta.url)), "assets-registry.mjs");
  run(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", script], { stdio: "ignore" });
  return resolve(dirname(MANIFEST), "assets.json");
}

export async function main(
  argv,
  {
    env = process.env,
    fetchImpl,
    log = console.log,
    manifestFile = MANIFEST,
    openManifestPr,
    checkManifestPr,
    refreshRegistry = manifestFile === MANIFEST ? writeSiteRegistry : undefined,
  } = {},
) {
  const args = parseArgs(argv.filter((a) => a !== "--yes" && a !== "--retired" && a !== "--strict" && a !== "--check"));
  const yes = argv.includes("--yes");
  const [command, target] = args._;
  if (args.help || !command) {
    log(USAGE);
    return args.help ? 0 : 1;
  }
  const fileEnv = args.envFile ? parseEnvFile(readFileSync(args.envFile, "utf8")) : {};
  const merged = {
    MEDIA_CDN_HOSTNAME: DEFAULT_PULL_ZONE,
    ...fileEnv,
    ...Object.fromEntries(Object.entries(env).filter(([, v]) => v)),
  };
  const manifest = readManifest(manifestFile);
  const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined;
  if (run) {
    return run({
      args,
      argv,
      target,
      merged,
      manifest,
      manifestFile,
      yes,
      fetchImpl,
      log,
      openManifestPr,
      checkManifestPr,
      refreshRegistry,
    });
  }
  log(USAGE);
  return 1;
}

await runAsMain(import.meta.url, "cdn-assets", main);
