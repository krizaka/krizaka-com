/* A product's status, read from the org data (`org.products` of @krizaka/org): the site never types one. Pure, so the
   tests and the build scripts share it (scripts/dev-preview-lib.mjs `readProductStatuses` reads the same data). */

import type { MemberKind, ProductStatus } from "@krizaka/org";

const PRODUCT: MemberKind = "product";
/** Whether a member of the family is a product. Krizaka Agents stands in the same group, but it is a method: no brand, no status. */
export const isProduct = ({ kind }: { kind: MemberKind }) => kind === PRODUCT;

/** The status the org data gives a product; a product the org does not carry is an error, never a default. */
export function statusOf(products: readonly { id: string; status: ProductStatus }[], id: string): ProductStatus {
  const found = products.find((p) => p.id === id);
  if (!found) throw new Error(`@krizaka/org carries no product "${id}": its status cannot be read`);
  return found.status;
}

/** Whether a product's public site is open, read from its org member (`urls.siteLive`, set by the data): the site never
 *  types it. A product the org does not carry is an error, never a default. */
export function siteLiveOf(members: readonly { id: string; urls: { siteLive: boolean } }[], id: string): boolean {
  const found = members.find((m) => m.id === id);
  if (!found) {
    throw new Error(`@krizaka/org carries no product "${id}": its site state cannot be read`);
  }
  return found.urls.siteLive;
}
