/* The footer's own row: the pages of this site, after the family's strip. The legal line and the accounts are @krizaka/org's,
   read by SiteFooter. Hrefs carry no locale (`localized`, lib/nav.ts); the words are messages: site.footer.<id>. */

export const FOOTER_LINKS = [
  { id: "services", href: "/services" },
  { id: "story", href: "/story" },
  { id: "changelog", href: "/changelog" },
  { id: "contact", href: "/contact" },
] as const;
