import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ThemeProvider, ThemeScript } from "@krizaka/ui/theme";
import { ThemeSync } from "../components/SiteTheme";
import { I18nProvider } from "../components/I18nProvider";
import SiteBar from "../components/SiteBar";
import SiteFooter from "../components/SiteFooter";
import RouteArrival from "../components/RouteArrival";
import { JsonLd } from "../components/JsonLd";
import { buildSiteGraph } from "@/lib/structured-data";
import { getDictionary } from "@/lib/i18n";
import { CDN_URL } from "@/lib/cdn";
import { SITE_URL } from "@/lib/site";
import "../globals.css";
/* The page blocks of @krizaka/ui (AGENTS.md §4.1): their stylesheet, imported by package path from the layout — never by
   a relative @import inside globals.css, which the production build dropped (#74). */
import "@krizaka/ui/blocks.css";
/* The storytelling kit of @krizaka/ui (/story, and its live examples on /docs/ui): its stylesheet, the same way. */
import "@krizaka/ui/story.css";
import { MotionObserver } from "@krizaka/ui/motion";
import { cn } from "@krizaka/ui/cn";

/* The two faces of the product register (@krizaka/ui): Plus Jakarta Sans for the titles, Atkinson Hyperlegible Next for the
   text — the files of @krizaka/fonts (SIL OFL 1.1), loaded by next/font/local so they are preloaded and fingerprinted, with
   next/font's metric-adjusted fallback (CLS 0). The latin file of each family covers English and French; globals.css gives
   them to the token roles (--kz-font-*); the monospace is the system's. The arguments must be literals, relative to this file.
   LCP: the first screen is text (a hero's h1 and lead), so both faces use `display: "optional"` — the text is painted once,
   in the brand face when it arrives within the block period (the usual case: preloaded, 25–50 kB), else in the
   metric-adjusted fallback for this visit only (cached for the next). With `swap`, a late face repainted the hero and moved
   the LCP by seconds on a slow phone. */
const textFace = localFont({
  src: "../../node_modules/@krizaka/fonts/files/web/atkinson-hyperlegible-next-latin-wght.woff2",
  weight: "400 700",
  variable: "--font-kz-text",
  display: "optional",
});
const displayFace = localFont({
  src: "../../node_modules/@krizaka/fonts/files/web/plus-jakarta-sans-latin-wght.woff2",
  weight: "500 800",
  variable: "--font-kz-display",
  display: "optional",
});

/* ─── SEO METADATA ─── */

interface LayoutProps {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === "en";

  return {
    title: {
      default: isEn
        ? "Krizaka — open-source software studio in Montréal"
        : "Krizaka — studio logiciel open source à Montréal",
      template: "%s | Krizaka",
    },
    description: isEn
      ? "Krizaka is an open-source software studio in Montréal, Québec. Krizaka UI and Krizaka Java, the building blocks of its products — Sovkora, Verikora, Folioviv — each on its own site."
      : "Krizaka est un studio logiciel open source à Montréal, au Québec. Krizaka UI et Krizaka Java, les briques de ses produits — Sovkora, Verikora, Folioviv — chacun sur son propre site.",
    keywords: [
      "studio logiciel open source Montréal",
      "design system React",
      "Krizaka UI",
      "Krizaka Java",
      "Spring Boot",
      "Loi 25 Québec",
      "IA souveraine Canada",
      "Krizaka Montréal",
      "open-source software studio Montreal",
      "React design system",
      "Spring Boot building blocks",
      "sovereign AI Quebec",
    ],
    icons: {
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/icon.png", sizes: "32x32", type: "image/png" },
      ],
      apple: { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    },
    metadataBase: new URL(SITE_URL),
    // Canonical + hreflang are set per page (see lib/seo buildAlternates), so a
    // subpage never inherits the homepage's canonical.
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      title: isEn ? "Krizaka — open-source software studio" : "Krizaka — studio logiciel open source à Montréal",
      description: isEn
        ? "Sovkora, Verikora and Folioviv, built in the open on our open-source stack: Krizaka UI, Krizaka Java and Krizaka TypeScript. Made in Montréal."
        : "Sovkora, Verikora et Folioviv, construits au grand jour sur notre pile open source : Krizaka UI, Krizaka Java et Krizaka TypeScript. Fait à Montréal.",
      type: "website",
      url: SITE_URL,
      siteName: "Krizaka",
      locale: isEn ? "en_US" : "fr_CA",
      alternateLocale: isEn ? "fr_CA" : "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: isEn ? "Krizaka — open-source software studio" : "Krizaka — studio logiciel open source à Montréal",
      description: isEn
        ? "Sovkora, Verikora and Folioviv, built in the open on our open-source stack: Krizaka UI, Krizaka Java and Krizaka TypeScript. Made in Montréal."
        : "Sovkora, Verikora et Folioviv, construits au grand jour sur notre pile open source : Krizaka UI, Krizaka Java et Krizaka TypeScript. Fait à Montréal.",
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // The paper of the product register (`--kz-surface-0` of @krizaka/ui), one per theme of the system; ThemeSync follows the button.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfbfa" },
    { media: "(prefers-color-scheme: dark)", color: "#111318" },
  ],
};

/* ─── ROOT LAYOUT ─── */

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}>) {
  const { locale } = await params;
  const validatedLocale = locale === "en" || locale === "fr" ? locale : "en";

  return (
    <html
      lang={validatedLocale}
      data-surface="product"
      className={cn(textFace.variable, displayFace.variable, "h-full")}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        {/* Applies the persisted theme (`kz-theme`), else the system's, before the first paint: no flash. The same defaultMode
            as the provider below. */}
        <ThemeScript defaultMode="system" />
        {/* The recordings, posters and gallery come from Bunny (lib/cdn.ts): open the connection early. */}
        <link rel="preconnect" href={CDN_URL} />
        {/* Sitewide linked @graph: Organization · WebSite · SoftwareApplication.
            Page-scoped schema (BreadcrumbList, FAQPage) is emitted per page. */}
        <JsonLd data={buildSiteGraph(validatedLocale)} />
        {/* Without JavaScript nothing waits to be revealed (@krizaka/ui motion.css, MotionObserver). */}
        <noscript>
          <style>
            {"[data-reveal],.bp-term pre>div{opacity:1!important;transform:none!important;filter:none!important}"}
          </style>
        </noscript>
      </head>
      <body className="flex min-h-dvh flex-col">
        <ThemeProvider defaultMode="system">
          <ThemeSync />
          <I18nProvider locale={validatedLocale} messages={getDictionary(validatedLocale)}>
            <RouteArrival />
            {/* The one bar of the site, sticky over every page; its skip link leads to the wrapper of the page. */}
            <SiteBar />
            <div id="contenu" tabIndex={-1}>
              {children}
            </div>
            {/* The one footer of the site: here, outside every page's main element, so it is the page's single contentinfo landmark. */}
            <SiteFooter />
          </I18nProvider>
          {/* The Krizaka motion conductor (@krizaka/ui/motion): reveals, off-screen pause, settle, pointer — no rAF loop. */}
          <MotionObserver />
        </ThemeProvider>
      </body>
    </html>
  );
}

export function generateStaticParams() {
  return [{ locale: "fr" }, { locale: "en" }];
}
