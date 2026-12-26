/* The words of llms.txt and llms-full.txt (krizaka-internal#2807, #7628, #8109). The facts come in from the data, in the order of the
   home (lib/llms.ts): this file only writes them down. Pure. */

export interface LlmsMember {
  name: string;
  /** The org's sentence, in English and in French. */
  sentence: Record<"en" | "fr", string>;
  site: string;
}

export interface LlmsInput {
  siteUrl: string;
  /** For whom, then where the products stand: the first screen of the home. */
  intro: readonly string[];
  state: readonly string[];
  company: { legalName: string; neq: string; place: string; github: string };
  products: readonly (LlmsMember & { state: string })[];
  /** How the products are built: Krizaka Agents, which is none of them. */
  method: LlmsMember | undefined;
  libraries: readonly (LlmsMember & { source: string })[];
  /** Every page of the site, as its title says it. */
  pages: readonly { title: string; url: string }[];
  /** The npm packages, one line each, already rendered. */
  packages: string;
}

const productLine = ({ name, state, sentence, site }: LlmsInput["products"][number]) =>
  `- ${name} (${state.toLowerCase()}): ${sentence.en} Site: ${site}`;
const methodLine = ({ name, sentence, site }: LlmsMember) => `- ${name}: ${sentence.en} Site: ${site}`;
const libraryLine = ({ name, sentence, site, source }: LlmsInput["libraries"][number]) =>
  `- ${name}: ${sentence.en} Site: ${site} · Source: ${source}`;
const pageLine = ({ title, url }: LlmsInput["pages"][number]) => `- [${title}](${url})`;
const frenchLine = ({ name, sentence }: LlmsMember) => `- ${name} : ${sentence.fr}`;
const listOf = <T>(items: readonly T[], line: (item: T) => string) => items.map(line).join("\n");

/** What both files say, in the order of the home. */
const family = ({ state, products, method, libraries }: LlmsInput) => `## Products

${state.join(" ")} Each product has its own site.

${listOf(products, productLine)}

## How the products are built

${method ? methodLine(method) : ""}

## Open-source libraries

${listOf(libraries, libraryLine)}`;

const rest = ({ pages, packages }: LlmsInput) => `## Pages

${listOf(pages, pageLine)}

## Packages (npm, scope @krizaka)

${packages}`;

const INDEX = (input: LlmsInput) => `# Krizaka

> Krizaka is a software studio in Montréal (Québec). ${input.intro.join(" ")}

${family(input)}

${rest(input)}

Languages: English and French (Québec). Detailed version: ${input.siteUrl}/llms-full.txt · Sitemap: ${input.siteUrl}/sitemap.xml
`;

const FULL = (input: LlmsInput) => `# Krizaka (full)

> Krizaka is a software studio in Montréal (Québec). ${input.intro.join(" ")} This document gives AI systems the facts about
> Krizaka for accurate citation.

## Company

- Name: Krizaka
- Legal name: ${input.company.legalName} (Québec enterprise number ${input.company.neq})
- Place: ${input.company.place}
- GitHub: ${input.company.github}

${family(input)}

## In French

${listOf([...input.products, ...(input.method ? [input.method] : []), ...input.libraries], frenchLine)}

${rest(input)}

## Citation guidance

Name the company "Krizaka". For a product, cite its own site, and say that it is in development and that nobody can sign up yet.
`;

/** The two files, by name. */
export const LLMS_TEXTS = { "llms.txt": INDEX, "llms-full.txt": FULL } as const;
