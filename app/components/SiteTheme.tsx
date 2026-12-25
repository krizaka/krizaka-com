"use client";

import { useTheme } from "@krizaka/ui/theme";

/* The paper of the product register (`--kz-surface-0` of @krizaka/ui, held by tests/register.test.mjs). */
const PAPERS = [
  { scheme: "light", color: "#fbfbfa" },
  { scheme: "dark", color: "#111318" },
] as const;
type Scheme = (typeof PAPERS)[number]["scheme"];
type Mode = ReturnType<typeof useTheme>["mode"];

/** When the browser reads a scheme's colour: with the system, or always and never once the reader chose with the button. */
export function mediaOf(scheme: Scheme, mode: Mode): string {
  if (mode === "system") {
    return `(prefers-color-scheme: ${scheme})`;
  }
  return mode === scheme ? "all" : "not all";
}

/** The browser's own frame (`theme-color`) on the theme shown. Drawn by the layout, not by Next's metadata: Next draws a page's
 *  metadata again after a navigation, and the reader's choice was lost. React lifts the two tags into the head. */
export function ThemeColor() {
  const { mode } = useTheme();
  return PAPERS.map(({ scheme, color }) => (
    <meta key={scheme} name="theme-color" content={color} media={mediaOf(scheme, mode)} />
  ));
}
