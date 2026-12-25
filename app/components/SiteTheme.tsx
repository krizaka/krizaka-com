"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "@krizaka/ui/theme";

/** Keeps the browser's own frame on the theme shown. The layout gives one `theme-color` per theme of the system: with no choice
 *  made the browser picks the right one; a choice made with the button leaves only the chosen theme's colour. A navigation draws
 *  the page's metadata again, so the choice is set again on every page. Renders nothing. */
export function ThemeSync() {
  const { mode } = useTheme();
  const pathname = usePathname();
  useEffect(() => {
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      const scheme = (meta.dataset.scheme ??= meta.media.includes("dark") ? "dark" : "light");
      if (mode === "system") {
        meta.media = `(prefers-color-scheme: ${scheme})`;
      } else {
        meta.media = mode === scheme ? "all" : "not all";
      }
    }
  }, [mode, pathname]);
  return null;
}
