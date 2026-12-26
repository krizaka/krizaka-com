/* Site navigation: the links of the bar (SiteBar), on every width. This site's own pages only: the other sites of the family
   are in the strip of the footer (lib/family.ts), this site's other pages in the footer's own row (lib/footer.ts). Hrefs
   carry no locale; `localized` puts it in front. */

export type { ProductStatus } from "./products.ts";

/** The words of a link are messages: site.nav.company.<id>.label. */
export interface NavLink {
  id: "products" | "services" | "about" | "contact";
  href: string;
}

export const NAV_BAR_LINKS: readonly NavLink[] = [
  // The products are a section of the home, no page of their own (/products answers 308 there, lib/product-redirects.ts).
  { id: "products", href: "/#products" },
  { id: "services", href: "/services" },
  { id: "about", href: "/about" },
  { id: "contact", href: "/contact" },
];

/** An internal href with the locale in front (`/about` → `/fr/about`, `/#products` → `/fr#products`); an absolute address unchanged. */
export function localized(href: string, locale: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
    return href;
  }
  return `/${locale}${href.replace(/^\/(?=#|$)/, "")}`;
}
