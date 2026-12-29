/* The rules of the home's motion (ADR UI-013, krizaka-internal#8566), pure: scripts/check-home-motion.mjs reads the page in a real
   browser and hands what it saw to them. */

export const PATHS = ["/en", "/fr"];
export const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "desktop", width: 1440, height: 900 },
];
/** The most a page may move while it loads (the sum of its layout shifts). */
export const MAX_SHIFT = 0.02;

const hidden = (sections) => sections.filter((s) => s.opacity < 1).map((s) => s.id);

/** The most the first screen may take to be whole, from the start of the page. */
export const MAX_ARRIVAL_MS = 3000;

/** On arrival: what is on the screen plays once and is whole soon after. */
export function firstScreenProblems(where, sections) {
  const late = sections.filter((s) => s.onScreen && (s.opacity < 1 || s.animated)).map((s) => s.id);
  return late.length ? [`${where}: the first screen is not whole after ${MAX_ARRIVAL_MS} ms: ${late.join(", ")}`] : [];
}

/** Down the page and back up: each section waited, appeared, and is still there. `waited` is asked only of what was below the screen. */
export function appearProblems(where, { arrival, reached, after }) {
  const below = arrival.filter((s) => !s.onScreen);
  const problems = [];
  if (!below.some((s) => s.opacity === 0)) problems.push(`${where}: no section waits below the first screen`);
  if (hidden(reached).length) problems.push(`${where}: never appeared: ${hidden(reached).join(", ")}`);
  if (hidden(after).length) problems.push(`${where}: hidden again on the way back: ${hidden(after).join(", ")}`);
  return problems;
}

/** Without the script, or under reduced motion: everything shows at once, wherever it stands. */
export function wholeProblems(where, sections) {
  if (!sections.length) return [`${where}: no section found`];
  return hidden(sections).length ? [`${where}: not visible: ${hidden(sections).join(", ")}`] : [];
}

export function shiftProblems(where, shift) {
  return shift < MAX_SHIFT
    ? []
    : [`${where}: the page moved while it loaded (${shift.toFixed(3)}, at most ${MAX_SHIFT})`];
}
