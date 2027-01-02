#!/usr/bin/env bash
# Smoke test of the production image (run by the shared node-ci.yml `container-smoke`, with CI_IMAGE = the image just built):
# the routes, the redirects, the SEO contracts on the HTML the server really sends, a real browser on the real container.
set -euo pipefail
IMAGE="${CI_IMAGE:-krizaka-com:ci}"
docker run -d --name site -p 3000:3000 "$IMAGE"
trap 'docker logs site | tail -20' EXIT
for _ in $(seq 1 30); do curl -fsS http://localhost:3000/api/health && break; sleep 1; done
check() { code=$(curl -s -o /dev/null -w '%{http_code}' "$@"); echo "$code $*"; [[ "$code" = "$EXPECT" ]]; }
EXPECT=200 check http://localhost:3000/en
EXPECT=308 check http://localhost:3000/fr/docs/ui
EXPECT=308 check http://localhost:3000/docs/ui/button
# The documentation hub left: its addresses lead to the libraries of the home, the UI block to its site (krizaka-internal#8108).
EXPECT=308 check http://localhost:3000/en/docs
EXPECT=308 check http://localhost:3000/en/open-source
EXPECT=308 check http://localhost:3000/fr/open-source/krizaka-ui
# Two views (2026-10-17): /products merged into the home, 308 to its products section.
EXPECT=308 check http://localhost:3000/en/products
# The products live on their own sites: their old addresses answer 308 (lib/product-redirects.ts).
EXPECT=308 check http://localhost:3000/en/products/verikora
EXPECT=308 check http://localhost:3000/docs/sovkora/cli
# The story is « À propos »; its captions and the films' pages are gone, with nothing in their place (krizaka-internal#8104).
EXPECT=308 check http://localhost:3000/en/story
EXPECT=404 check http://localhost:3000/en/story/captions/verikora
EXPECT=404 check http://localhost:3000/en/films/montrer-son-travail
EXPECT=200 check http://localhost:3000/sitemap.xml
EXPECT=200 check http://localhost:3000/llms.txt
EXPECT=307 check http://localhost:3000/
EXPECT=404 check http://localhost:3000/en/this-page-does-not-exist
# No delivery channel configured: the contact API fails closed.
EXPECT=503 check -X POST http://localhost:3000/api/contact -H 'content-type: application/json' \
  -d '{"name":"CI","email":"ci@example.com","company":"","topic":"other","message":"Container smoke test.","locale":"en"}'
# The SEO contract on the HTML the server really sends (canonical www, hreflang, JSON-LD, robots, llms.txt).
node scripts/check-seo.mjs --base http://localhost:3000
# 360–1440 px, dark and light: no page scrolls sideways (a real browser on the real container).
npm ci --ignore-scripts --no-audit --no-fund
# The family contract shared by every Krizaka site (robots, AI crawlers, sitemap, llms.txt, JSON-LD back to the Organization): the
# `krizaka-seo-family` bin of @krizaka/config, the same audit as every other site.
npm run seo:check
node_modules/.bin/playwright install --with-deps chromium
node scripts/check-overflow.mjs --base http://localhost:3000
# Accessibility: axe-core WCAG 2.1 AA (contrast, names, labels, landmarks) on every sitemap page, dark and light, phone and
# desktop; a11y-baseline.json is the ratchet (a new violation fails, the count only goes down).
node scripts/check-a11y.mjs --base http://localhost:3000
# A footer link lands at the top of its page, heading focused; one footer landmark per page.
node scripts/check-arrival.mjs --base http://localhost:3000
# The home: each section below the first screen appears once, and everything shows without the script or under reduced motion.
node scripts/check-home-motion.mjs --base http://localhost:3000
# « Le cadre » in a real browser: no ring on a heading focused by script, the ring for the keyboard on a control
node scripts/check-focus-ring.mjs
# The privacy officer's address is not in the HTML; a click (keyboard) reveals it; the contact form is the no-JS fallback (#5222).
node scripts/check-privacy-officer.mjs --base http://localhost:3000
