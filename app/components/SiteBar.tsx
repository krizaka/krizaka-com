"use client";

/* The bar of every page, drawn once by the locale layout: @krizaka/ui's NavBar with this site's own pages (lib/nav.ts), the
   theme and the language. On a phone the panel holds the same links and the same preferences. The skip link comes first: it is
   the first Tab stop, to the wrapper of the page (`#contenu`, in the layout). `kz-site-bar` is what scripts/check-overflow.mjs
   measures: the edges of the page's frame. */

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";
import { org } from "@krizaka/org";
import { ProductLogo } from "@krizaka/ui";
import { languagesFor } from "@krizaka/ui/language-switch";
import { NavBar } from "@krizaka/ui/nav-bar";
import { Page } from "@krizaka/ui/page";
import { SkipLink } from "@krizaka/ui/skip-link";
import { ThemeToggle } from "@krizaka/ui/theme";
import { LOCALE_COOKIE, LOCALES } from "@/lib/locales";
import { localized, NAV_BAR_LINKS } from "@/lib/nav";
import { useI18n } from "./I18nProvider";

export default function SiteBar() {
  const { t, locale } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  const m = t.site.menu;
  const links = NAV_BAR_LINKS.map(({ id, href }) => {
    const address = localized(href, locale);
    return { id, href: address, label: t.site.nav.company[id].label, active: address === pathname };
  });
  const theme = <ThemeToggle variant="ghost" label={m.theme} className="size-11" />;
  const language = (
    <NavBar.Language
      label={m.language}
      current={locale}
      languages={languagesFor(pathname, LOCALES)}
      linkAs={RememberedLink}
    />
  );

  return (
    <>
      <SkipLink href="#contenu">{m.skip}</SkipLink>
      <Page className="sticky top-3 z-40 pt-3 [view-transition-name:site-bar]">
        <NavBar.Root label={m.mainAria} compactAfter={false} className="kz-site-bar max-w-none">
          <NavBar.Brand asChild>
            <Link href={`/${locale}`} aria-label={m.homeAria}>
              <ProductLogo id="krizaka" size={24} animated={false} />
              {org.brand.name}
            </Link>
          </NavBar.Brand>
          <NavBar.Items>
            {links.map((link) => (
              <NavBar.Link key={link.id} asChild active={link.active} className="h-11 min-w-11 justify-center">
                <Link href={link.href}>{link.label}</Link>
              </NavBar.Link>
            ))}
          </NavBar.Items>
          <NavBar.Actions>
            <span className="hidden items-center gap-1 md:inline-flex">
              {theme}
              {language}
            </span>
            <NavBar.Mobile openLabel={m.open} closeLabel={m.close}>
              {links.map((link) => (
                <NavBar.MobileLink key={link.id} asChild active={link.active}>
                  <Link href={link.href}>{link.label}</Link>
                </NavBar.MobileLink>
              ))}
              <NavBar.MobilePreferences label={m.preferences}>
                {theme}
                {language}
              </NavBar.MobilePreferences>
            </NavBar.Mobile>
          </NavBar.Actions>
        </NavBar.Root>
      </Page>
    </>
  );
}

/** A language link that first remembers the choice in the family's cookie, so an unprefixed address opens in this language next time.
    A plain link, not the router's: the page in the other language loads as a document, themed before its first paint, and the
    browser cross-fades the two (globals.css). Through the router, <html> is drawn again without its theme: a black flash. */
function RememberedLink({ href, onClick, children, ...props }: ComponentProps<"a">) {
  return (
    <a
      {...props}
      href={href}
      onClick={(e) => {
        onClick?.(e);
        document.cookie = `${LOCALE_COOKIE}=${props.hrefLang}; path=/; max-age=31536000; samesite=lax`;
      }}
    >
      {children}
    </a>
  );
}
