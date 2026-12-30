import type { Metadata } from "next";
import PrivacyOfficer from "./PrivacyOfficer";
import ReadingPage from "./ReadingPage";
import { format, getDictionary, type Locale } from "@/lib/i18n";
import { localizedMetadata } from "@/lib/seo";
import { COMPANY } from "@/lib/site";

/* The texts name the company from `COMPANY` (lib/site.ts: its legal name and NEQ, as the REQ publishes them). They describe what
   the code and the infrastructure really do today (no analytics, contact form only); a lawyer reviews them before they are final. */
type LegalKind = "privacy" | "terms";

/** The route props of a legal page. */
export interface LegalPageProps {
  params: Promise<{ locale: string }>;
}

const shareOf = (locale: Locale, page: LegalKind) => {
  const { metaTitle: title, metaDescription: description } = getDictionary(locale).site.legal[page];
  return { title, description };
};

/** « * … » is a note: small print, right under the paragraph that carries the asterisk. */
const isNote = (paragraph: string) => paragraph.startsWith("* ");

/** The metadata of a legal page, from site.legal.<page>. */
export async function legalMetadata({ params }: LegalPageProps, page: LegalKind): Promise<Metadata> {
  const { locale } = await params;
  return localizedMetadata(locale, { path: `/${page}`, en: shareOf("en", page), fr: shareOf("fr", page) });
}

/** A legal page (privacy, terms) on the reading layout: its sections come from messages → site.legal.<page>, word for word. */
export default function LegalPage({ locale, page }: Readonly<{ locale: string; page: LegalKind }>) {
  const legal = getDictionary(locale).site.legal;
  const doc = legal[page];
  return (
    <ReadingPage
      title={doc.title}
      // A page that changed alone carries its own date (site.legal.privacy.updated); the others share site.legal.updated.
      lead={"updated" in doc && typeof doc.updated === "string" ? doc.updated : legal.updated}
      tocLabel={legal.toc}
      chapters={doc.sections.map((section, i) => ({
        // A section may name its anchor (`/privacy#accounts`, linked from blog.krizaka.com); the others are numbered.
        id: "id" in section && typeof section.id === "string" ? section.id : `section-${i + 1}`,
        title: section.title,
        children: [
          ...section.paragraphs.map((p) => (
            <p key={p} className={isNote(p) ? "-mt-2! text-body-sm text-fg-secondary" : undefined}>
              {format(p, COMPANY)}
            </p>
          )),
          // The privacy officer's address is revealed by a click, never written in the HTML (lib/privacy-officer.ts).
          ...(page === "privacy" && "id" in section && section.id === "privacy-officer"
            ? [<PrivacyOfficer key="officer" />]
            : []),
        ],
      }))}
    />
  );
}
