// The build's HTML and RSC payload (every page) hold no Krizaka address: address harvesters read the HTML (krizaka-internal#5222).
// Runs on `.next/` when a build exists (npm run build, CI); skipped on a bare checkout.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ADDRESS = /[A-Za-z0-9._+-]+@(?:[a-z0-9-]+\.)*(?:krizaka|verikora|folioviv|sovkora|kridoc)\.com/g;
const ROOT = new URL("../.next/server/app", import.meta.url).pathname;
const TEXT = /\.(html|rsc|segment\.rsc|body)$/;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      yield* files(p);
    } else if (TEXT.test(name)) {
      yield p;
    }
  }
}

test("no page of the build carries a Krizaka address, privacy pages included", { skip: !existsSync(ROOT) }, () => {
  const all = [...files(ROOT)];
  assert.ok(
    all.some((f) => f.includes("privacy")),
    "the privacy pages are in the build",
  );
  for (const f of all) {
    assert.deepEqual(readFileSync(f, "utf8").match(ADDRESS) ?? [], [], f);
  }
});
