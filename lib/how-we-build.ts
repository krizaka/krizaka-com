/* Krizaka Agents, the technology the products are built with, for llms.txt (lib/llms.ts). Its name and address are the org's
   (`family` of @krizaka/org, which holds the private members): never an address typed here. */
import { family } from "@krizaka/org";

export const AGENTS_ID = "agents";
/** The proper noun, used only until the org publishes the `agents` member. */
const FALLBACK_NAME = "Krizaka Agents";

type Member = (typeof family)[number];

export function howWeBuild(members: readonly Member[] = family) {
  const m = members.find((x) => x.id === AGENTS_ID);
  return {
    name: m?.name ?? FALLBACK_NAME,
    // The org's address (private members included, `family`), never typed here and never the repository: no source here.
    siteUrl: m?.urls.site ?? "",
  };
}
