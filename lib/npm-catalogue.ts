/* What a package of the registry is, in a few words: read by lib/llms.ts, tested by tests/llms.test.mjs (no import alias:
   Node strips the types and runs it as is). */

/** The first clause of a registry description — what the package is, before the list of what it holds. Whole words,
    never an ellipsis: the full description stays on npm. */
export function summary(description: string): string {
  const text = description.trim();
  const cut = text.search(/[:.;](\s|$)/);
  return (cut > 0 ? text.slice(0, cut) : text).trim();
}
