/* Which keys of the messages a source reads, asked of the TypeScript checker (krizaka-internal#8109): en.json is the
   dictionary's type, so `site.home.title` in a page resolves to the very line of en.json that holds it. An object that leaves
   the dictionary's type is read whole when it goes to a record of any words, and key by key when it goes to a type that names its keys. */
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript";

const ROOT = resolve(import.meta.dirname, "../..");
const MESSAGES = join(ROOT, "messages/en.json");

const sources = ["app", "lib"].flatMap((folder) =>
  readdirSync(join(ROOT, folder), { recursive: true })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => join(ROOT, folder, file)),
);

function programOf() {
  const { config } = ts.readConfigFile(join(ROOT, "tsconfig.json"), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, ROOT);
  return ts.createProgram(sources, { ...options, noEmit: true, incremental: false });
}

/** `site.home.title` of a property written in en.json; an item of a list counts for its list. */
function pathOf(declaration) {
  const names = [];
  for (let node = declaration; node; node = node.parent)
    if (ts.isPropertyAssignment(node)) names.unshift(node.name.text);
  return names.join(".");
}

/** Every key of en.json that holds words. */
function leavesOf(file) {
  const leaves = new Set();
  const visit = (node) => {
    if (ts.isPropertyAssignment(node) && !ts.isObjectLiteralExpression(node.initializer)) {
      const nested =
        ts.isArrayLiteralExpression(node.initializer) && node.initializer.elements.some(ts.isObjectLiteralExpression);
      if (!nested) leaves.add(pathOf(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return leaves;
}

/** The keys no source reads. */
export function unreadMessages() {
  const program = programOf();
  const checker = program.getTypeChecker();
  const messages = program.getSourceFile(MESSAGES);
  const read = new Set();
  const whole = new Set();
  const inMessages = (symbol) => symbol?.declarations?.filter((d) => d.getSourceFile() === messages) ?? [];
  const mark = (symbol) => inMessages(symbol).forEach((d) => read.add(pathOf(d)));
  const holders = (type) => (type.isUnion() ? type.types : [type]);
  const keysOf = (type) =>
    holders(type)
      .flatMap((t) => checker.getPropertiesOfType(t))
      .filter((p) => inMessages(p).length > 0);

  /** `words[id]`: the keys the type of `id` names, or every key when it is any string. */
  const markIndexed = (node) => {
    const index = checker.getTypeAtLocation(node.argumentExpression);
    const literals = holders(index).every((t) => t.isStringLiteral()) ? holders(index).map((t) => t.value) : undefined;
    for (const key of keysOf(checker.getTypeAtLocation(node.expression)))
      if (!literals || literals.includes(key.name)) mark(key);
  };
  /** What a type outside the dictionary takes of these keys: those it names, at every level; a record of any words takes all. */
  const take = (keys, wanted, node) => {
    const named = new Map(checker.getPropertiesOfType(wanted).map((key) => [key.name, key]));
    const open = named.size === 0 || wanted.getStringIndexType();
    for (const key of keys) {
      if (open) inMessages(key).forEach((d) => whole.add(pathOf(d)));
      else if (named.has(key.name)) takeOne(key, checker.getTypeOfSymbolAtLocation(named.get(key.name), node), node);
    }
  };
  const takeOne = (key, type, node) => {
    mark(key);
    const inner = keysOf(checker.getTypeOfSymbolAtLocation(key, node));
    if (inner.length > 0) take(inner, checker.getNonNullableType(type), node);
  };
  /** An expression whose words go where the dictionary's type is not known any more: a record of any words, a cast. */
  const markEscaping = (node) => {
    // `{ ...words }` takes them all.
    if (ts.isSpreadAssignment(node.parent)) return keysOf(checker.getTypeAtLocation(node)).forEach(mark);
    const unpacked = ts.isVariableDeclaration(node.parent) && ts.isObjectBindingPattern(node.parent.name);
    if (unpacked) return; // each name it takes is read above
    const keys = keysOf(checker.getTypeAtLocation(node));
    const target =
      keys.length > 0 &&
      (ts.isAsExpression(node.parent) ? checker.getTypeAtLocation(node.parent) : checker.getContextualType(node));
    if (!target || target === checker.getUnknownType()) return;
    const wanted = checker.getNonNullableType(target);
    if (keysOf(wanted).length === 0) take(keys, wanted, node);
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node)) mark(checker.getSymbolAtLocation(node.name));
    if (ts.isElementAccessExpression(node)) markIndexed(node);
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const name = (node.propertyName ?? node.name).getText();
      keysOf(checker.getTypeAtLocation(node.parent))
        .filter((key) => key.name === name)
        .forEach(mark);
    }
    if (ts.isExpression(node)) markEscaping(node);
    ts.forEachChild(node, visit);
  };
  for (const file of sources) visit(program.getSourceFile(file));
  const isRead = (leaf) => {
    const steps = leaf.split(".");
    const above = steps.map((_, i) => steps.slice(0, i + 1).join("."));
    return above.some((path) => whole.has(path)) || read.has(leaf);
  };
  return { total: leavesOf(messages).size, unread: [...leavesOf(messages)].filter((leaf) => !isRead(leaf)) };
}
