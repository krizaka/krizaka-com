/* The order of the products where the documentation hub, llms.txt and the contact form list them: Sovkora, the engine the
   others run on, first, then Verikora, Folioviv, Kridoc, then any other product as listed (founder, 2026-11-06,
   krizaka-internal#2714). The home's own sections are in lib/home.ts. */

const PRODUCT_ORDER: readonly string[] = ["sovkora", "verikora", "folioviv", "kridoc"];

export function productOrder<T extends { id: string }>(products: readonly T[]): T[] {
  const rank = ({ id }: T) => (PRODUCT_ORDER.includes(id) ? PRODUCT_ORDER.indexOf(id) : PRODUCT_ORDER.length);
  return [...products].sort((a, b) => rank(a) - rank(b));
}
