import type { MetadataRoute } from "next";
import { org } from "@krizaka/org";
import { DEFAULT_LOCALE, getDictionary } from "@/lib/i18n";

/** The company's own manifest: a product has its own site, and its own manifest there. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: org.brand.name,
    short_name: org.brand.name,
    description: getDictionary(DEFAULT_LOCALE).site.manifest.description,
    start_url: "/",
    display: "standalone",
    // The paper of the dark theme (`--kz-surface-0` of the product register): the icon opens on the mark, on its own ground.
    background_color: "#111318",
    theme_color: "#111318",
    icons: [
      { src: "/icon1.png", sizes: "192x192", type: "image/png" },
      { src: "/icon2.png", sizes: "512x512", type: "image/png" },
      { src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
