/* The products' public addresses (founder, 2026-11-04, krizaka-internal#2373): each product's commercial www domain
   (www.verikora.com, www.folioviv.com, www.sovkora.com), from @krizaka/org (`brandOf(id).domains.site`) through
   lib/product-sites.json (scripts/gen-product-sites.mjs; next.config.ts's CommonJS loader cannot import the ESM-only package),
   kept equal to the package by tests/product-sites.test.mjs. Until a product opens there (`siteState`), its www address is its
   waiting face (krizaka/krizaka-coming-soon). Every link, the sitemap, llms.txt and the JSON-LD use it — never a
   code-name host (www.<code>.com, dev.<code>.com stay the products' development addresses). Pure: tests and scripts share it. */

import sites from "./product-sites.json" with { type: "json" };

export const PRODUCT_IDS = ["sovkora", "verikora", "folioviv", "kridoc"] as const;
export type ProductId = (typeof PRODUCT_IDS)[number];

/** The products that publish releases (the changelog's chips, its release-notes link): Kridoc's source is public and it cuts releases,
 *  but krizaka/.github's release-repos.json does not list it yet, so the changelog has nothing of it to filter: no chip and no
 *  « Release notes » until it does (krizaka-internal#3559). */
export const RELEASE_PRODUCT_IDS = ["sovkora", "verikora", "folioviv"] as const satisfies readonly ProductId[];

/** What a product's address answers today, read from its org status, never typed: `live` once its site is open (a dev
 *  preview), `waiting` while its address still shows the « coming soon » page. */
export const siteState = (status: string): "live" | "waiting" => (status === "devPreview" ? "live" : "waiting");

/** The public origin of a product (`https://www.verikora.com`). */
export const siteUrlOf = (id: ProductId): string => (sites as Record<ProductId, string>)[id];
/** Its host, as a card shows it (`www.verikora.com`). */
export const siteHostOf = (id: ProductId) => new URL(siteUrlOf(id)).hostname;
