/* The pages of the site, one entry each: its address, its title in a browser and its title on the page, which its share image
   draws (krizaka-internal#2833). The words are the messages the page itself reads. The sitemap and llms.txt read this list. */

import { getDictionary, type TranslationDictionary } from "./i18n";

type Site = TranslationDictionary["site"];
/** The two titles of a page, out of its words. */
type Titles = Readonly<{ metaTitle: string; title: string }>;
interface SitePage {
  id: string;
  path: string;
  words: (site: Site) => Titles;
}

export const SITE_PAGES = [
  {
    id: "home",
    path: "",
    words: ({ home }: Site) => ({ metaTitle: home.metaTitle, title: home.hero.title.join("\n") }),
  },
  { id: "about", path: "/about", words: ({ about }: Site) => about },
  { id: "services", path: "/services", words: ({ services }: Site) => services },
  { id: "changelog", path: "/changelog", words: ({ changelog }: Site) => changelog },
  { id: "contact", path: "/contact", words: ({ contactPage }: Site) => contactPage },
  { id: "privacy", path: "/privacy", words: ({ legal }: Site) => legal.privacy },
  { id: "terms", path: "/terms", words: ({ legal }: Site) => legal.terms },
] as const satisfies readonly SitePage[];

export type SharePage = (typeof SITE_PAGES)[number]["id"];

/** The card of one page in one language: its title and the address it lives at. */
export function shareCardOf(id: SharePage, locale: string) {
  const { path, words } = SITE_PAGES.find((page) => page.id === id)!;
  return { title: words(getDictionary(locale).site).title, address: `www.krizaka.com/${locale}${path}` };
}
