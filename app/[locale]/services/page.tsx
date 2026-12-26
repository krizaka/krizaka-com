import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import { org } from "@krizaka/org";
import { DescriptionList } from "@krizaka/ui/description-list";
import { Section } from "@krizaka/ui/page";
import { PageHero } from "@krizaka/ui/page-hero";
import { JsonLd } from "@/app/components/JsonLd";
import { Action, QUESTION_PAIRS, Split, TEXT_LINK } from "@/app/components/PageParts";
import { contactHref } from "@/lib/contact";
import { BLOG, sentenceOf, type Member } from "@/lib/family";
import { spokenHostOf } from "@/lib/home";
import { asLocale, format, getDictionary, type Locale, type TranslationDictionary } from "@/lib/i18n";
import { localized } from "@/lib/nav";
import { localizedMetadata } from "@/lib/seo";
import { OFFERS, PROOF, QUESTIONS, SERVICES_SECTIONS, type ServicesSection } from "@/lib/services-page";
import { BLOG_HOME } from "@/lib/site";
import { buildServiceJsonLd } from "@/lib/structured-data";

interface Props {
  params: Promise<{ locale: string }>;
}

const shareOf = (locale: Locale) => {
  const { metaTitle: title, lead: description } = getDictionary(locale).site.services;
  return { title, description };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return localizedMetadata(locale, { path: "/services", en: shareOf("en"), fr: shareOf("fr") });
}

/* « Krizaka Entreprise » (longform): two services in plain words, what they stand on, four questions and one action, the contact
   form (krizaka-internal#8105). The order and the lists are lib/services-page.ts, the words are messages (site.services). No
   price, no figure, and no line on how a product is installed or hosted (founder, 2026-12-24). */

type Part = Readonly<{ locale: Locale; site: TranslationDictionary["site"] }>;

const HERO = { "--kz-hero-bottom": "0.5rem" } as CSSProperties;
const ROWS = "m-0 list-[''] divide-y divide-border-default border-y border-border-default p-0";
const NAME = "m-0 font-display text-title-md text-fg";
const LINE = "mt-1.5 mb-0 max-w-[58ch] text-body-lg text-fg";

/** The page's one action, in the first screen and at the end. */
function Contact({ locale, site }: Part) {
  return <Action href={localized(contactHref("services", "business"), locale)}>{site.home.hero.action}</Action>;
}

function Hero({ locale, site }: Part) {
  const { title, lead } = site.services;
  return (
    <PageHero
      className="site-hero"
      backdrop="none"
      style={HERO}
      title={title}
      aside={
        <div className="grid w-full max-w-120 gap-4">
          <p className="m-0 text-body-lg text-fg-secondary">{lead}</p>
          <Contact locale={locale} site={site} />
        </div>
      }
    />
  );
}

function Offers({ site }: Part) {
  const { offersTitle, offersLabel, offers, coverLabel } = site.services;
  return (
    <Split id="offers" title={offersTitle} spacing="sm">
      <ul aria-label={offersLabel} className={ROWS}>
        {OFFERS.map((id) => (
          <li key={id} className="py-6">
            <h3 className={NAME}>{offers[id].name}</h3>
            <p className={LINE}>{offers[id].hook}</p>
            <ul aria-label={coverLabel} className="mt-3 mb-0 grid list-[''] gap-1.5 p-0 text-body-md text-fg-secondary">
              {offers[id].features.map((feature) => (
                <li key={feature} className="max-w-[62ch]">
                  {feature}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </Split>
  );
}

/** A library says the org's sentence, as on the home; the blog says this page's, and opens in the reader's language. */
function Proof({ locale, site }: Part) {
  const { proof, blog } = site.services;
  const rowOf = (member: Member) =>
    member === BLOG
      ? { ...blog, href: BLOG_HOME[locale] }
      : { title: member.name, line: sentenceOf(member, locale), href: member.urls.site };
  return (
    <Split id="proof" title={proof.title} lead={proof.lead}>
      <ul aria-label={proof.label} className={ROWS}>
        {PROOF.map((member) => {
          const { title, line, href } = rowOf(member);
          return (
            <li key={member.id} className="py-5">
              <h3 className={NAME}>{title}</h3>
              <p className={LINE}>{line}</p>
              {href && (
                <p className="mt-1 mb-0">
                  <a href={href} className={TEXT_LINK}>
                    {spokenHostOf(href)}
                  </a>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Split>
  );
}

function Questions({ site }: Part) {
  const { title, items } = site.services.faq;
  return (
    <Split id="questions" title={title}>
      <DescriptionList
        className={QUESTION_PAIRS}
        items={QUESTIONS.map((id) => ({
          term: items[id].q,
          details: format(items[id].a, { license: org.company.license }),
        }))}
      />
    </Split>
  );
}

function Closing({ locale, site }: Part) {
  const { closing } = site.home;
  return (
    <Section id="contact" title={closing.title} lead={closing.lead}>
      <Contact locale={locale} site={site} />
    </Section>
  );
}

const PARTS: Record<ServicesSection, (props: Part) => ReactNode> = {
  hero: Hero,
  offers: Offers,
  proof: Proof,
  questions: Questions,
  closing: Closing,
};

export default async function Services({ params }: Readonly<Props>) {
  const locale = asLocale((await params).locale);
  const { site } = getDictionary(locale);
  const { eyebrow, lead, offers } = site.services;
  return (
    <main className="kz-site-main">
      <JsonLd
        data={buildServiceJsonLd(locale, {
          name: eyebrow,
          description: lead,
          covers: OFFERS.map((id) => offers[id].name),
        })}
      />
      {SERVICES_SECTIONS.map((id) => {
        const Drawn = PARTS[id];
        return <Drawn key={id} locale={locale} site={site} />;
      })}
    </main>
  );
}
