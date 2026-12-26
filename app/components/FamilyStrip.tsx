import { ProductLogo } from "@krizaka/ui";
import { familyLabels, type SiteId } from "@krizaka/ui/sites";
import { MARKED, nameOf, UNDER_THE_KRIZAKA_MARK } from "@/lib/family";
import type { Locale } from "@/lib/locales";

/* Stand-in for the family strip of @krizaka/ui (krizaka-internal#8092): this file leaves when the library has it.
   The members that have a mark, each with its mark and its name; under them the sites that wear the Krizaka mark, in words. The
   current site is plain text. No badge, no repository, no description. */

const ITEM = "inline-flex min-h-11 min-w-11 items-center gap-2 text-body-sm";
const CURRENT = `${ITEM} font-semibold text-fg`;
const LINK = `${ITEM} rounded-sm text-fg-secondary no-underline hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring`;

export default function FamilyStrip({ locale, current }: Readonly<{ locale: Locale; current: SiteId }>) {
  return (
    <nav
      aria-label={familyLabels[locale].family}
      className="w-full min-w-0 border-b border-border-default pb-4 lg:col-span-full"
      data-family-strip
    >
      <ul className="m-0 flex list-[''] flex-wrap gap-x-7 gap-y-0 p-0">
        {MARKED.map((member) => {
          const content = (
            <>
              <ProductLogo id={member.id} size={20} animated={false} />
              {member.name}
            </>
          );
          return (
            <li key={member.id}>
              {member.id === current ? (
                <span aria-current="page" className={CURRENT}>
                  {content}
                </span>
              ) : (
                <a href={member.urls.site ?? undefined} className={LINK}>
                  {content}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <ul className="m-0 flex list-[''] flex-wrap gap-x-6 gap-y-0 p-0">
        {UNDER_THE_KRIZAKA_MARK.map((member) => (
          <li key={member.id}>
            <a href={member.urls.site ?? undefined} className={LINK}>
              {nameOf(member, locale)}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
