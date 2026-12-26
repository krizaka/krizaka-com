/* Which published package belongs to a product we operate: llms.txt lists the open-source ones only (lib/llms.ts). A pure
   rule over what npm says of the package (no import alias: Node strips the types and runs it), tested by tests/llms.test.mjs. */

import retiredIds from "./retired-product-ids.json" with { type: "json" };

const GITHUB = "https://github.com/krizaka/";

/** The org repository a package's source URL names (`https://github.com/krizaka/krizaka-ui/tree/main/…` → `krizaka-ui`). */
const repositoryOf = (url: string | undefined): string | undefined =>
  url?.startsWith(GITHUB)
    ? url
        .slice(GITHUB.length)
        .split(/[/#]/)[0]!
        .replace(/\.git$/, "")
    : undefined;

/** Whether a package's source repository is an operated product's (`<product>`, `<product>-cli`): not part of the open-source
    list. A package published before the renames still names its repository by the retired id (`<retired>-ui-kit`): the
    same product. */
export const isOperatedPackage = (
  npmMeta: Record<string, { repository?: string }> | undefined,
  name: string,
  products: readonly string[],
): boolean => {
  const repo = repositoryOf(npmMeta?.[name]?.repository);
  return Boolean(repo && [...products, ...Object.keys(retiredIds)].some((p) => repo === p || repo.startsWith(`${p}-`)));
};
