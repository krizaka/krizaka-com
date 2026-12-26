/* The redirects next.config.ts serves, read the way Next.js reads them: the first rule that takes the address and whose
   conditions hold, matched with the same path-to-regexp (6.x), a condition on the whole header (Next.js adds `^` and `$`). */
import { createRequire } from "node:module";

import "./render.mjs";

const { match } = createRequire(import.meta.url)("path-to-regexp");
const { default: config } = await import("@/next.config");
const rules = (await config.redirects()).map((rule) => ({ ...rule, matches: match(rule.source) }));

/** Whether a header meets a condition, as Next.js decides it (shared/lib/router/utils/prepare-destination). */
export const meets = (condition, header) => new RegExp(`^${condition.value}$`).test(header);

/** Where an address goes for a browser that asks for `language`, its parameters filled; `undefined` when no rule takes it. */
export const go = (path, language = "") => {
  const rule = rules.find((r) => {
    const conditions = r.has ?? [];
    return r.matches(path) && conditions.every((c) => meets(c, language));
  });
  if (!rule) return undefined;
  const { params } = rule.matches(path);
  const to = rule.destination.replace(/:(\w+)/g, (_, name) => params[name]);
  return { to, status: rule.statusCode ?? (rule.permanent ? 308 : 307) };
};
