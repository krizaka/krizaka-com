import type { CSSProperties, ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { DescriptionList } from "@krizaka/ui/description-list";
import { Section } from "@krizaka/ui/page";
import { PageHero } from "@krizaka/ui/page-hero";
import { JsonLd } from "@/app/components/JsonLd";
import { Action, INLINE_LINK, READING_PAIRS, Split, TEXT_LINK } from "@/app/components/PageParts";
import { ABOUT_SECTIONS, COMPANY_FACTS, FOUNDER, type AboutSection } from "@/lib/about";
import { contactHref } from "@/lib/contact";
import { METHOD } from "@/lib/family";
import { asLocale, getDictionary, type Locale, type TranslationDictionary } from "@/lib/i18n";
import { localized } from "@/lib/nav";
import { localizedMetadata } from "@/lib/seo";
import { BLOG_HOME, SITE_URL } from "@/lib/site";
import { buildAboutJsonLd } from "@/lib/structured-data";

interface Props {
  params: Promise<{ locale: string }>;
}

const shareOf = (locale: Locale) => {
  const { metaTitle: title, lead: description } = getDictionary(locale).site.about;
  return { title, description };
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return localizedMetadata(locale, { path: "/about", en: shareOf("en"), fr: shareOf("fr") });
}

/* « À propos » (longform): what Krizaka makes and for whom, who publishes the site, the opening question, the name, how the work
   is done, what comes next, and the contact form (krizaka-internal#8103). The order and the facts are lib/about.ts, the words are
   messages (site.about). Static: no figure, no film, no script of its own. */

type Part = Readonly<{ locale: Locale; site: TranslationDictionary["site"] }>;

const HERO = { "--kz-hero-bottom": "0.5rem" } as CSSProperties;
/** The site of Krizaka Agents, which says how the work is done. */
const AGENTS_SITE = METHOD?.urls.site ?? SITE_URL;
/** The running text of a section: one measure, the reading size. */
const TEXT = "grid max-w-[34rem] gap-4 text-body-lg text-fg [&_p]:m-0";

/** `a <b>word</b> b` of a message: the marked word is the Arabic one, said in its language and its direction. */
function Passage({ text }: Readonly<{ text: string }>) {
  const [before, word, after] = text.split(/<\/?b>/);
  return (
    <p>
      {before}
      {word && (
        <span lang="ar" dir="rtl">
          {word}
        </span>
      )}
      {after}
    </p>
  );
}

function Hero({ site }: Part) {
  return (
    <PageHero
      className="site-hero"
      backdrop="none"
      style={HERO}
      title={site.about.title}
      aside={<p className="m-0 w-full max-w-120 text-body-lg text-fg-secondary">{site.about.lead}</p>}
    />
  );
}

function Company({ locale, site }: Part) {
  const { company } = site.about;
  return (
    <Split id="company" title={company.title} spacing="sm">
      <DescriptionList
        className={READING_PAIRS}
        items={[
          { term: company.legalName, details: COMPANY_FACTS.legalName },
          { term: company.founder, details: FOUNDER },
          { term: company.neq, details: COMPANY_FACTS.neq },
          { term: company.place, details: COMPANY_FACTS.place },
          { term: company.state, details: site.home.state.join(" ") },
          {
            term: company.law,
            details: (
              <>
                {company.lawLine}
                <span className="block">
                  <Link href={localized("/privacy", locale)} className={TEXT_LINK}>
                    {company.lawLink}
                  </Link>
                </span>
              </>
            ),
          },
        ]}
      />
    </Split>
  );
}

function Question({ site }: Part) {
  const { title, body } = site.about.question;
  return (
    <Split id="question" title={title} spacing="sm">
      <div className={TEXT}>
        <p>{body}</p>
      </div>
    </Split>
  );
}

function Name({ site }: Part) {
  const { title, passage } = site.about.name;
  return (
    <Split id="name" title={title} spacing="sm">
      <div className={TEXT}>
        {passage.map((text) => (
          <Passage key={text} text={text} />
        ))}
      </div>
    </Split>
  );
}

function Work({ site }: Part) {
  const { title, body, link } = site.about.work;
  return (
    <Split id="work" title={title} spacing="sm">
      <div className={TEXT}>
        <p>{body}</p>
        <p>
          <a href={AGENTS_SITE} className={TEXT_LINK}>
            {link}
          </a>
        </p>
      </div>
    </Split>
  );
}

/** What comes next, then the page's last line: the long story is on the blog, in the reader's language. */
function Next({ locale, site }: Part) {
  const { next, blog } = site.about;
  return (
    <Split id="next" title={next.title} lead={next.lead} spacing="sm">
      <DescriptionList
        className={READING_PAIRS}
        items={[
          {
            term: next.soon.title,
            details: (
              <>
                {next.soon.body}
                {/* An empty marker, not `list-none`: Safari would drop the list's role. */}
                <ul className="mt-2 mb-0 list-[''] p-0 text-body-md text-fg-secondary">
                  {next.soon.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </>
            ),
          },
          { term: next.later.title, details: next.later.body },
        ]}
      />
      <p className="mt-6 mb-0 max-w-[34rem] text-body-lg text-fg">
        {blog.before}
        <a href={BLOG_HOME[locale]} className={INLINE_LINK}>
          {blog.link}
        </a>
        {blog.after}
      </p>
    </Split>
  );
}

function Closing({ locale, site }: Part) {
  const { closing, hero } = site.home;
  return (
    <Section id="contact" title={closing.title} lead={closing.lead}>
      <Action href={localized(contactHref("about"), locale)}>{hero.action}</Action>
    </Section>
  );
}

const PARTS: Record<AboutSection, (props: Part) => ReactNode> = {
  hero: Hero,
  company: Company,
  question: Question,
  name: Name,
  work: Work,
  next: Next,
  closing: Closing,
};

export default async function About({ params }: Readonly<Props>) {
  const locale = asLocale((await params).locale);
  const { site } = getDictionary(locale);
  const { title: name, description } = shareOf(locale);
  return (
    <main className="kz-site-main">
      <JsonLd data={buildAboutJsonLd(locale, { name, description })} />
      {ABOUT_SECTIONS.map((id) => {
        const Drawn = PARTS[id];
        return <Drawn key={id} locale={locale} site={site} />;
      })}
    </main>
  );
}
