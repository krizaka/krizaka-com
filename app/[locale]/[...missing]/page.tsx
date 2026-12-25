import type { Metadata } from "next";
import { notFound } from "next/navigation";

/* Any address that matches no page: the locale's not-found page, with the site's frame. */

/** « Not found » here too: without it the browser puts the layout's title back over the 404's. */
export function generateMetadata(): Metadata {
  notFound();
}

export default function Missing() {
  notFound();
}
