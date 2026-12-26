/* The share image of a page (founder, 2026-11-07, krizaka-internal#2833), drawn at build by Next's `ImageResponse` in the look of the
   pages (krizaka-internal#8109): the Krizaka mark, the page's own title in Plus Jakarta Sans, its address in Atkinson
   Hyperlegible Next, on one left edge. The colours are @krizaka/tokens' light theme, the faces @krizaka/fonts' files. Each
   route's `opengraph-image.tsx` calls it with its words (lib/og-pages.ts). */

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { themes } from "@krizaka/tokens/native";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = "image/png";

const { surface0, textPrimary, textSecondary } = themes.light;

/* Each call holds its whole path from the project's root (Next's own guide), so the standalone build traces these files and
   nothing else. The mark is @krizaka/ui's drawing, copied until the package ships it as a file (krizaka-internal#8093). */
const files = () =>
  Promise.all([
    readFile(join(process.cwd(), "lib/marks/krizaka-light.svg")),
    readFile(join(process.cwd(), "node_modules/@krizaka/fonts/files/native/PlusJakartaSans-Bold.ttf")),
    readFile(join(process.cwd(), "node_modules/@krizaka/fonts/files/native/AtkinsonHyperlegibleNext-Regular.ttf")),
  ]);

/** The side of the mark, in pixels, and the empty margin of its file on the left: without it the pen stands on the text's edge. */
const MARK = 128;
const MARK_MARGIN = Math.round(MARK * 0.32);

/** The words of one card. */
export interface ShareCard {
  title: string;
  /** Where the page lives, as people read it: `www.krizaka.com/fr/about`. */
  address: string;
}

/** The title's size: a long one steps down so it holds in three lines (the first step its length fits under). */
const TITLE_STEPS = [
  { upTo: 40, size: 84 },
  { upTo: 70, size: 72 },
  { upTo: Infinity, size: 60 },
] as const;
const titleSize = (title: string) => TITLE_STEPS.find((step) => title.length <= step.upTo)?.size;

/** A title of two sentences comes with its line break. */
const TITLE = {
  display: "flex",
  whiteSpace: "pre-wrap",
  fontFamily: "Jakarta",
  lineHeight: 1.12,
  letterSpacing: -1.5,
} as const;

export async function shareImage({ title, address }: ShareCard): Promise<ImageResponse> {
  const [mark, display, text] = await files();
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 96px",
        background: surface0,
        color: textPrimary,
        fontFamily: "Atkinson",
      }}
    >
      <div
        style={{
          width: MARK,
          height: MARK,
          marginLeft: -MARK_MARGIN,
          backgroundImage: `url(data:image/svg+xml;base64,${mark.toString("base64")})`,
          backgroundSize: `${MARK}px ${MARK}px`,
        }}
      />
      <div style={{ ...TITLE, fontSize: titleSize(title) }}>{title}</div>
      <div style={{ display: "flex", fontSize: 30, color: textSecondary }}>{address}</div>
    </div>,
    {
      ...OG_SIZE,
      fonts: [
        { name: "Jakarta", data: display, style: "normal", weight: 700 },
        { name: "Atkinson", data: text, style: "normal", weight: 400 },
      ],
    },
  );
}
