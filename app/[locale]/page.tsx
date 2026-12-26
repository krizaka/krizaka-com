import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { org } from "@krizaka/org";
import { ProductLogo } from "@krizaka/ui";
import { cn } from "@krizaka/ui/cn";
import { DescriptionList } from "@krizaka/ui/description-list";
import { Section } from "@krizaka/ui/page";
import { PageHero } from "@krizaka/ui/page-hero";
import { Action, READING_PAIRS, Sentences, Split, State, TEXT_LINK, TwoLines } from "@/app/components/PageParts";
import { contactHref } from "@/lib/contact";
import { LIBRARIES, PRODUCTS, sentenceOf, type Member } from "@/lib/family";
import { HOME_OFFERS, HOME_SECTIONS, spokenHostOf, type HomeSection } from "@/lib/home";
import { asLocale, format, getDictionary, type Locale, type TranslationDictionary } from "@/lib/i18n";
import { localized } from "@/lib/nav";
import { isProduct } from "@/lib/product-status";
import { localizedMetadata } from "@/lib/seo";

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return localizedMetadata(locale, {
    path: "/",
    en: {
      title: "Krizaka — open-source software studio in Montréal",
      description:
        "Krizaka is a Montréal software studio building products — Sovkora, Verikora and Folioviv — and the open-source stack under them: Krizaka UI and Krizaka Java.",
    },
    fr: {
      title: "Krizaka — studio logiciel open source à Montréal",
      description:
        "Krizaka est un studio logiciel montréalais qui construit des produits — Sovkora, Verikora et Folioviv — et la pile open source qui les porte : Krizaka UI et Krizaka Java.",
    },
  });
}

/* HOME (landing): who Krizaka works for, its products, the open libraries, the offer for companies, how we work, and the
   contact form (krizaka-internal#8102). The order is lib/home.ts, the family is @krizaka/org's (lib/family.ts), the words are
   messages (site.home). Static: no figure, no film, no timer, no script of its own. */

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
  children,
}: Readonly<{ name: ReactNode; line: string; size: keyof typeof ROW; children: ReactNode }>) {
  const { item, links } = ROW[size];
  return (
    <li className={cn("grid gap-x-16 gap-y-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]", item)}>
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
      backdrop="none"
      style={HERO}
      title={<TwoLines sentences={hero.title} />}
      aside={
        <div className="grid w-full max-w-120 gap-4">
          <p className="m-0 text-body-lg text-fg-secondary">{hero.lead}</p>
          <State sentences={state} />
          <ContactAction locale={locale} site={site} />
        </div>
      }
    />
  );
}

/** The hero goes straight into the products: their heading is for a screen reader and for the bar's first link. */
function Products({ locale, site }: Part) {
  const { title, label } = site.home.products;
  const states: Partial<Record<Member["status"], { long: string }>> = site.nav.status; // a released product says none, nor the method
  return (
    <Section aria-labelledby="products" spacing="sm">
      <h2 id="products" className="sr-only">
        {title}
      </h2>
      <ul aria-label={label} className={LEDGER}>
        {PRODUCTS.map((member) => (
          <Row
            key={member.id}
            size="product"
            line={sentenceOf(member, locale)}
            name={
              <h3 className="m-0 flex items-center gap-3 self-start font-display text-title-lg font-semibold text-fg">
                <ProductLogo id={member.id} size={32} animated={false} />
                {member.name}
              </h3>
            }
          >
            {isProduct(member) && states[member.status] && <span>{states[member.status]?.long}.</span>}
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
    <Section id="libraries" title={title} lead={format(lead, { license: org.company.license })}>
      <ul aria-label={label} className={LEDGER}>
        {LIBRARIES.map((member) => (
          <Row
            key={member.id}
            size="library"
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
    <Split id="services" title={title} lead={lead}>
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

function Ways({ site }: Part) {
  const { title, rows } = site.home.ways;
  return (
    <Split id="ways" title={title}>
      <Sentences rows={rows} label={title} />
    </Split>
  );
}

function Closing({ locale, site }: Part) {
  const { closing, state } = site.home;
  return (
    <Section id="contact" title={closing.title} lead={closing.lead}>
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
  ways: Ways,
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
