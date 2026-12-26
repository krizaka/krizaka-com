"use client";

/* The page change of the whole site: @krizaka/ui's PageTransition, keyed by the address, so only a change of page fades (never a
   section of the same page, a search parameter). Its opacity-only form is in globals.css, with the change of language. */

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PageTransition } from "@krizaka/ui/motion";

export default function RoutePageTransition({ children }: Readonly<{ children: ReactNode }>) {
  return <PageTransition routeKey={usePathname()}>{children}</PageTransition>;
}
