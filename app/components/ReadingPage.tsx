import type { CSSProperties, ReactNode } from "react";
import { Page, SectionHeading } from "@krizaka/ui/page";
import { PageHero } from "@krizaka/ui/page-hero";
import { Toc } from "@krizaka/ui/toc";

/* A page one reads (the terms, the privacy policy): the text in a column of 34rem on the page's left edge, the contents on its right
   from 64rem and in a row above it on a narrower screen. Stand-in until @krizaka/ui has this layout (krizaka-internal#8094): its
   `LegalPage` puts the contents on the left, so the text leaves the edge the site's other pages share. */

export interface Chapter {
  /** The anchor of the chapter's title. */
  id: string;
  title: string;
  children: ReactNode;
}

/** The space under a title, on a page one reads. */
export const READING_HERO = { "--kz-hero-bottom": "0.5rem" } as CSSProperties;

/** A title as the site draws one: it ends its sentence. The message keeps its words. */
export const ended = (title: string): string => (/[.?!…]$/.test(title) ? title : `${title}.`);

export default function ReadingPage({
  title,
  lead,
  tocLabel,
  chapters,
}: Readonly<{ title: string; lead: string; tocLabel: string; chapters: readonly Chapter[] }>) {
  return (
    <main className="kz-site-main">
      <PageHero backdrop="none" style={READING_HERO} title={ended(title)} lead={lead} />
      <Page className="pt-8 pb-24 lg:pt-12">
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-16 gap-y-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <aside className="kz-toc-aside min-w-0 lg:col-start-2 lg:row-start-1">
            <Toc
              label={tocLabel}
              items={chapters.map((chapter) => ({ id: chapter.id, label: ended(chapter.title) }))}
              className="lg:max-w-64 [&_.kz-label]:font-sans! [&_a]:min-h-11!"
            />
          </aside>
          <article className="min-w-0 max-w-[34rem] lg:col-start-1 lg:row-start-1">
            {chapters.map((chapter) => (
              <section
                key={chapter.id}
                aria-labelledby={chapter.id}
                className="border-t border-border-default py-10 first:border-t-0 first:pt-0"
              >
                <SectionHeading
                  id={chapter.id}
                  size="sm"
                  title={ended(chapter.title)}
                  className="mb-4 scroll-mt-(--kz-anchor-offset)"
                />
                <div className="grid gap-4 text-body-md text-fg [&_p]:m-0">{chapter.children}</div>
              </section>
            ))}
          </article>
        </div>
      </Page>
    </main>
  );
}
