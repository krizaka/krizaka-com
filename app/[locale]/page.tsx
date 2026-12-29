import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { org } from "@krizaka/org";
import { ProductLogo } from "@krizaka/ui";
import { cn } from "@krizaka/ui/cn";
import { DescriptionList } from "@krizaka/ui/description-list";
import { Section } from "@krizaka/ui/page";
import { PageHero } from "@krizaka/ui/page-hero";
import { Action, READING_PAIRS, Split, State, TEXT_LINK, TwoLines } from "@/app/components/PageParts";
import { contactHref } from "@/lib/contact";
import { LIBRARIES, PRODUCTS, sentenceOf, stateOf } from "@/lib/family";
import { HOME_OFFERS, HOME_SECTIONS, spokenHostOf, type HomeSection } from "@/lib/home";
import { asLocale, format, getDictionary, type Locale, type TranslationDictionary } from "@/lib/i18n";
import { localized } from "@/lib/nav";
import { localizedMetadata } from "@/lib/seo";

interface Props {
  params: Promise<{ locale: string }>;
}

const shareOf = (locale: Locale) => {
  const { metaTitle: title, hero } = getDictionary(locale).site.home;
  return { title, description: hero.lead };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return localizedMetadata(locale, { path: "/", en: shareOf("en"), fr: shareOf("fr") });
}

/* HOME (landing): who Krizaka works for, its products, the open libraries, the offer for companies, how we work, and the
   contact form (krizaka-internal#8102). The order is lib/home.ts, the family is @krizaka/org's (lib/family.ts), the words are
   messages (site.home). No figure, no film, no timer, no script of its own: the title is written, the rows and the sections
   rise into place once, when they are reached: the arrival of @krizaka/ui (`data-arrive`, `reveal`, krizaka-internal#8566). */

type Part = Readonly<{ locale: Locale; site: TranslationDictionary["site"] }>;

const HERO = { "--kz-hero-bottom": "0.5rem" } as CSSProperties;
/* Stand-in: @krizaka/ui has no list of rows that is not a card. */
const LEDGER = "m-0 list-[''] divide-y divide-border-default border-y border-border-default p-0";
/** The two sizes of a row, as on the board: a product's, and a library's. */
const ROW = {
  product: { item: "py-6", links: "gap-x-4" },
  library: { item: "py-5", links: "gap-x-5" },
} as const;

/** One member of the family on the page's grid (1 : 1.6): its name on the left, its sentence and its links on the right. */
function Row({
  name,
  line,
  size,
  order,
  children,
}: Readonly<{ name: ReactNode; line: string; size: keyof typeof ROW; order: number; children: ReactNode }>) {
  const { item, links } = ROW[size];
  return (
    <li
      data-reveal="rise"
      style={{ "--kz-delay": `calc(var(--lead, 0ms) + ${order * 90}ms)` } as CSSProperties}
      className={cn("grid gap-x-16 gap-y-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]", item)}
    >
      {name}
      <div className="min-w-0">
        <p className="m-0 max-w-[58ch] text-body-lg text-fg">{line}</p>
        {/* The type is on its own element: `cn` reads `text-body-sm` and `text-fg-secondary` as one choice and drops the size. */}
        <div className="mt-1 text-body-sm text-fg-secondary">
          <p className={cn("m-0 flex flex-wrap items-center", links)}>{children}</p>
        </div>
      </div>
    </li>
  );
}

function SiteLink({ url }: Readonly<{ url: string | null }>) {
  return url ? (
    <a href={url} className={TEXT_LINK}>
      {spokenHostOf(url)}
    </a>
  ) : null;
}

function ContactAction({ locale, site }: Part) {
  return <Action href={localized(contactHref("home"), locale)}>{site.home.hero.action}</Action>;
}

function Hero({ locale, site }: Part) {
  const { hero, state } = site.home;
  return (
    <PageHero
      className="site-hero"
      data-arrive=""
      backdrop="none"
      style={HERO}
      title={<TwoLines sentences={hero.title} />}
      aside={
        <div className="grid w-full max-w-120 gap-4">
          <p className="m-0 text-body-lg text-fg-secondary">{hero.lead}</p>
          <ContactAction locale={locale} site={site} />
          <State sentences={state} />
        </div>
      }
    />
  );
}

/** The hero goes straight into the products: their heading is for a screen reader and for the bar's first link. */
function Products({ locale, site }: Part) {
  const { title, label } = site.home.products;
  return (
    <Section aria-labelledby="products" spacing="sm">
      <h2 id="products" className="sr-only">
        {title}
      </h2>
      {/* On a wide screen the rows share the first screen with the title: they wait for it. */}
      <ul aria-label={label} className={cn(LEDGER, "lg:[--lead:500ms]")}>
        {PRODUCTS.map((member, order) => (
          <Row
            key={member.id}
            size="product"
            order={order}
            line={sentenceOf(member, locale)}
            name={
              <h3 className="m-0 flex items-center gap-3 self-start font-display text-title-lg font-semibold text-fg">
                <span data-reveal-mark="" className="inline-flex">
                  <ProductLogo id={member.id} size={32} animated={false} />
                </span>
                {member.name}
              </h3>
            }
          >
            {stateOf(member, site) && <span>{stateOf(member, site)}.</span>}
            <SiteLink url={member.urls.site} />
          </Row>
        ))}
      </ul>
    </Section>
  );
}

/** The libraries wear the Krizaka mark: their rows are text only. They are public: a row links its site and its source. */
function Libraries({ locale, site }: Part) {
  const { title, lead, label, source } = site.home.libraries;
  return (
    <Section id="libraries" title={title} lead={format(lead, { license: org.company.license })} reveal="section">
      <ul aria-label={label} className={LEDGER}>
        {LIBRARIES.map((member, order) => (
          <Row
            key={member.id}
            size="library"
            order={order}
            line={sentenceOf(member, locale)}
            name={<h3 className="m-0 self-start font-display text-title-md text-fg">{member.name}</h3>}
          >
            <SiteLink url={member.urls.site} />
            {member.urls.repo && (
              <a href={member.urls.repo} className={TEXT_LINK} aria-label={format(source, { name: member.name })}>
                {site.products.source}
              </a>
            )}
          </Row>
        ))}
      </ul>
    </Section>
  );
}

function Services({ locale, site }: Part) {
  const { title, lead, cta, parts } = site.home.services;
  return (
    <Split id="services" title={title} lead={lead} reveal="section">
      <DescriptionList
        className={READING_PAIRS}
        items={HOME_OFFERS.map((id) => ({ term: parts[id].title, details: parts[id].line }))}
      />
      <p className="mt-3 mb-0">
        <Link href={localized("/services", locale)} className={TEXT_LINK}>
          {cta}
        </Link>
      </p>
    </Split>
  );
}

function Closing({ locale, site }: Part) {
  const { closing, state } = site.home;
  return (
    <Section id="contact" title={closing.title} lead={closing.lead} reveal="section">
      <ContactAction locale={locale} site={site} />
      <div className="mt-5">
        <State sentences={state} />
      </div>
    </Section>
  );
}

const PARTS: Record<HomeSection, (props: Part) => ReactNode> = {
  hero: Hero,
  products: Products,
  libraries: Libraries,
  services: Services,
  closing: Closing,
};

export default async function Home({ params }: Readonly<Props>) {
  const locale = asLocale((await params).locale);
  const { site } = getDictionary(locale);
  return (
    <main className="kz-site-main">
      {HOME_SECTIONS.map((id) => {
        const Drawn = PARTS[id];
        return <Drawn key={id} locale={locale} site={site} />;
      })}
    </main>
  );
}
