import { Fragment, type ReactNode } from "react";
import { Section, SectionHeading } from "@krizaka/ui/page";
import ButtonLink from "./ButtonLink";

/* Stand-ins for the parts of a plain page that @krizaka/ui does not have yet (krizaka-internal#8090): this file, and the
   `.site-hero` rule of app/globals.css, leave when the library has them. */

const LINK =
  "rounded-sm text-fg-accent underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring";

/** A link inside a sentence: the accent, underlined, at the sentence's own size. */
export const INLINE_LINK = LINK;

/** A link on its own line: the same, in a 44 px target. */
export const TEXT_LINK = `inline-flex min-h-11 min-w-11 items-center text-body-md ${LINK}`;

const PAIRS = "gap-0 divide-y divide-border-default border-y border-border-default [&_dd]:mt-1.5 [&_dd]:max-w-[58ch]";

/** The pairs of `DescriptionList` (made for a details panel) at the reading sizes, with the hairlines of the other rows. */
export const READING_PAIRS = `${PAIRS} [&>div]:py-4 [&_dd]:text-body-lg [&_dt]:text-body-sm`;

/** The same pairs as questions and answers: the question takes the size of a row's heading. The colours have a selector of their
    own: under one variant, tailwind-merge takes `text-title-md` and `text-fg` for the same property and keeps only the last. */
export const QUESTION_PAIRS = `${PAIRS} [&>div]:py-5 [&_dd]:text-body-md [&>div>dd]:text-fg-secondary [&_dt]:font-display [&_dt]:text-title-md [&>div>dt]:text-fg`;

/** A title of short sentences, each one on its own line. */
export function TwoLines({ sentences }: Readonly<{ sentences: readonly string[] }>) {
  return sentences.map((sentence, index) => (
    <Fragment key={sentence}>
      {index > 0 && " "}
      <span className="block">{sentence}</span>
    </Fragment>
  ));
}

/** A state, in the page's own type: the line breaks between two sentences, never inside one. */
export function State({ sentences }: Readonly<{ sentences: readonly string[] }>) {
  return (
    <p className="m-0 text-body-sm text-fg-secondary">
      {sentences.map((sentence, index) => (
        <Fragment key={sentence}>
          {index > 0 && " "}
          <span className="inline-block">{sentence}</span>
        </Fragment>
      ))}
    </p>
  );
}

/** Steps in order, each a whole sentence, with a hairline between them. An empty marker, not `list-none`: Safari drops the role of a
    list that has none. */
export function Sentences({ rows, label }: Readonly<{ rows: readonly string[]; label: string }>) {
  return (
    <ol aria-label={label} className="m-0 list-[''] divide-y divide-border-default border-y border-border-default p-0">
      {rows.map((row) => (
        <li key={row} className="py-5 text-body-lg text-fg">
          <span className="block max-w-[58ch]">{row}</span>
        </li>
      ))}
    </ol>
  );
}

/** A heading on the left, its content on the right, about 1 : 1.6; one column on a phone. */
export function Split({
  id,
  title,
  lead,
  aside,
  children,
  spacing,
  reveal,
}: Readonly<{
  id: string;
  title: string;
  lead?: string;
  aside?: ReactNode;
  children: ReactNode;
  spacing?: "sm" | "md" | "lg";
  reveal?: "section";
}>) {
  return (
    <Section aria-labelledby={id} spacing={spacing} reveal={reveal}>
      <div className="grid gap-x-16 gap-y-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="min-w-0 self-start">
          <SectionHeading id={id} title={title} lead={lead} />
          {aside}
        </div>
        <div data-rise={reveal ? "" : undefined} className="min-w-0">
          {children}
        </div>
      </div>
    </Section>
  );
}

/** The page's one primary action. */
export function Action({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <ButtonLink href={href} variant="primary" size="lg" className="justify-self-start">
      {children}
    </ButtonLink>
  );
}
