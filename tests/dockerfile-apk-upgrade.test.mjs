import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// krizaka-internal#5566: the image scan failed on busybox and OpenSSL (fixable HIGH) because a cached `apk upgrade` layer
// kept the packages of the day it was built. The command text is what keys the layer: both stages say `--available`.
const dockerfile = readFileSync(new URL("../Dockerfile", import.meta.url), "utf8");

test("every stage that upgrades its apk packages does it with `--available`, so a cached layer cannot keep a fixed HIGH", () => {
  const upgrades = dockerfile.match(/^RUN apk upgrade .*$/gm) ?? [];
  assert.equal(upgrades.length, 2, "the base and the runner stages");
  for (const line of upgrades) assert.match(line, /^RUN apk upgrade --no-cache --available\b/);
});
