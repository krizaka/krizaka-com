import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { locale as routeLocale } from "next/root-params";
import { PageHero } from "@krizaka/ui/page-hero";
import { TEXT_LINK } from "@/app/components/PageParts";
import { asLocale, getDictionary } from "@/lib/i18n";
import { localized } from "@/lib/nav";

/* A page that is not there: its code, small, above a title that says it in words, one sentence, and the ways back. The code is
   hidden from a screen reader: the title says the same. The not-found boundary receives no params: the language is the route's
   root parameter. */

const wordsOf = (locale: string) => getDictionary(locale).site.notFound;
const HERO = { "--kz-hero-bottom": "0.5rem" } as CSSProperties;

export async function generateMetadata(): Promise<Metadata> {
  return { title: wordsOf(asLocale((await routeLocale()) ?? "")).metaTitle };
}

export default async function NotFound() {
  const locale = asLocale((await routeLocale()) ?? "");
  const t = wordsOf(locale);
  const ways = [
    { href: "/", label: t.home },
    { href: "/about", label: t.about },
    { href: "/contact", label: t.contact },
  ];
  return (
    <main>
      <PageHero
        backdrop="none"
        className="pb-24"
        style={HERO}
        title={
          <>
            <span
              aria-hidden
              className="mb-3 block font-sans text-body-md font-semibold tracking-normal text-fg tabular-nums"
            >
              {t.code}
            </span>
            {t.title}
          </>
        }
        lead={t.text}
      >
        <nav aria-label={t.label}>
          <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-0 p-0">
            {ways.map((way) => (
              <li key={way.href}>
                <Link href={localized(way.href, locale)} className={TEXT_LINK}>
                  {way.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </PageHero>
    </main>
  );
}
