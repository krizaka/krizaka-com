"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { usePathname } from "next/navigation";
import { org } from "@krizaka/org";
import { SiteFooter as LibraryFooter } from "@krizaka/ui/site-footer";
import { familyLabels } from "@krizaka/ui/sites";
import FamilyStrip from "./FamilyStrip";
import { useI18n } from "./I18nProvider";
import { FOOTER_LINKS } from "@/lib/footer";
import { localized } from "@/lib/nav";

/* The footer of every page, drawn once by the locale layout: the family's strip, this site's own pages (lib/footer.ts), then one
   line with the company's legal identity, its legal pages and its accounts, all three read from @krizaka/org. */
export default function SiteFooter() {
  const { t, locale } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  const f = t.site.footer;
  const { legalName, neq, city } = org.company;

  return (
    <LibraryFooter
      current="krizaka"
      path={pathname}
      labels={familyLabels[locale]}
      linkAs={QuietLink}
      config={{
        label: f.label,
        columns: [],
        legal: {
          legalName,
          neq,
          city,
          showVersion: false,
          links: org.footer.legal.map(({ id, label }) => ({ label: label[locale], href: localized(`/${id}`, locale) })),
        },
        social: org.links.social.map(({ id, label, url }) => ({ id, label, href: url })),
      }}
    >
      <FamilyStrip locale={locale} current="krizaka" />
      <nav
        aria-label={f.companyColumn}
        className="flex w-full min-w-0 flex-wrap gap-x-6 gap-y-0 lg:col-span-full"
        data-own-links
      >
        {FOOTER_LINKS.map(({ id, href }) => {
          const address = localized(href, locale);
          return (
            <LibraryFooter.Link
              key={id}
              asChild
              active={address === pathname}
              className="inline-flex min-h-11 min-w-11 items-center"
            >
              <QuietLink href={address}>{f[id]}</QuietLink>
            </LibraryFooter.Link>
          );
        })}
      </nav>
    </LibraryFooter>
  );
}

/** The router's link without prefetch: a footer would otherwise prefetch all its pages on every page. */
function QuietLink(props: ComponentProps<typeof Link>) {
  return <Link prefetch={false} {...props} />;
}
