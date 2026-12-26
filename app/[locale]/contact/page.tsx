import type { CSSProperties } from "react";
import type { Metadata } from "next";
import { Section, SectionHeading } from "@krizaka/ui/page";
import { PageHero } from "@krizaka/ui/page-hero";
import ContactForm from "@/app/components/ContactForm";
import { Sentences, TEXT_LINK } from "@/app/components/PageParts";
import { LIBRARIES } from "@/lib/family";
import { asLocale, format, getDictionary, type Locale } from "@/lib/i18n";
import { localizedMetadata } from "@/lib/seo";

interface Props {
  params: Promise<{ locale: string }>;
}

const shareOf = (locale: Locale) => {
  const { metaTitle: title, lead: description } = getDictionary(locale).site.contactPage;
  return { title, description };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return localizedMetadata(locale, { path: "/contact", en: shareOf("en"), fr: shareOf("fr") });
}

/* One plain form for every message (krizaka-internal#8106), on the page and never folded; beside it, what happens next and the
   four libraries, whose questions are public. The addresses of the libraries are the org's (lib/family.ts). */

const HERO = { "--kz-hero-bottom": "0.5rem" } as CSSProperties;

export default async function Contact({ params }: Readonly<Props>) {
  const page = getDictionary(asLocale((await params).locale)).site.contactPage;
  return (
    <main className="kz-site-main">
      <PageHero
        className="site-hero"
        backdrop="none"
        style={HERO}
        title={page.title}
        aside={<p className="m-0 max-w-120 text-body-lg text-fg-secondary">{page.lead}</p>}
      />
      <Section aria-label={page.form} spacing="sm">
        <div className="grid gap-x-16 gap-y-16 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <ContactForm />
          <div className="grid min-w-0 content-start gap-14">
            <section aria-labelledby="next">
              <SectionHeading id="next" size="sm" title={page.nextTitle} />
              <Sentences ordered rows={page.steps} label={page.nextTitle} />
            </section>
            <section aria-labelledby="libraries">
              <SectionHeading id="libraries" size="sm" title={page.librariesTitle} lead={page.librariesLead} />
              <ul className="m-0 list-[''] divide-y divide-border-default border-y border-border-default p-0">
                {LIBRARIES.map((library) => (
                  <li key={library.id}>
                    <a href={`${library.urls.repo}/issues`} className={TEXT_LINK}>
                      {format(page.issues, { name: library.name })}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-4 mb-0 text-body-sm text-fg-secondary">{page.publicNote}</p>
            </section>
          </div>
        </div>
      </Section>
    </main>
  );
}
