/* Renders a component of the site to HTML in a test, as the server does: Node loads the .tsx files through TypeScript's
   own transpiler and resolves the `@/` alias, so a test reads what a visitor gets and not how the file is written. */
import { existsSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";
import ts from "typescript";

const ROOT = join(import.meta.dirname, "..", "..");
const EXTENSIONS = ["", ".ts", ".tsx", ".json"];
const onDisk = (path) => EXTENSIONS.map((ext) => path + ext).find((file) => /\.\w+$/.test(file) && existsSync(file));
const ROOT_PARAMS = "data:text/javascript,export const locale = async () => globalThis.routeLocale;";
const LOCAL_FONT = "data:text/javascript,export default () => ({ variable: '' });";
const own = (url) => url?.startsWith("file:") && !url.includes("/node_modules/");

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith("@/"))
      return { url: pathToFileURL(onDisk(join(ROOT, specifier.slice(2)))).href, shortCircuit: true };
    if (specifier.startsWith(".") && own(context.parentURL)) {
      const file = onDisk(fileURLToPath(new URL(specifier, context.parentURL)));
      if (file) return { url: pathToFileURL(file).href, shortCircuit: true };
    }
    // The root parameters exist only inside a build of Next.
    if (specifier === "next/root-params") return { url: ROOT_PARAMS, shortCircuit: true };
    // Next's compiler replaces the call that loads a face; run as it is, it throws.
    if (specifier === "next/font/local") return { url: LOCAL_FONT, shortCircuit: true };
    // Next ships no `exports` map: its entry points are files.
    if (/^next\/[\w-]+$/.test(specifier)) return next(`${specifier}.js`, context);
    return next(specifier, context);
  },
  load(url, context, next) {
    // A stylesheet draws nothing here.
    if (/\.css$/.test(url)) return { format: "module", source: "", shortCircuit: true };
    if (own(url) && url.endsWith(".json"))
      return {
        format: "module",
        source: `export default ${readFileSync(fileURLToPath(url), "utf8")}`,
        shortCircuit: true,
      };
    if (!own(url) || !/\.tsx?$/.test(url)) return next(url, context);
    const fileName = fileURLToPath(url); // its extension says whether `<T>` opens an element
    const { outputText } = ts.transpileModule(readFileSync(fileName, "utf8"), {
      fileName,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { AppRouterContext } = await import("next/dist/shared/lib/app-router-context.shared-runtime.js");
const { ThemeProvider } = await import("@krizaka/ui/theme");
const { PathnameContext, SearchParamsContext } =
  await import("next/dist/shared/lib/hooks-client-context.shared-runtime.js");

/** The language `next/root-params` answers. */
export const setRouteLocale = (locale) => {
  globalThis.routeLocale = locale;
};

/** The HTML of a component of the site's frame (default export of `file`) at `address` (a path, and a query if there is one), in
    the language of that path. */
export function renderAt(file, address, props = {}) {
  const [path, query] = address.split("?");
  return render(file, path, new URLSearchParams(query), props);
}

/** The same HTML as the build writes it: nobody has asked for the page yet, so what reads the query gives way to its fallback. */
export const renderStatic = (file, path, props = {}) => render(file, path, null, props);

async function render(file, path, query, props) {
  const { getDictionary } = await import("@/lib/i18n");
  const { I18nProvider } = await import("@/app/components/I18nProvider");
  const { default: Component } = await import(`@/${file}`);
  const locale = path.split("/")[1];
  setRouteLocale(locale);
  // An async server component is awaited here: the static renderer takes only what it returns.
  const element =
    Component.constructor.name === "AsyncFunction" ? await Component(props) : createElement(Component, props);
  const page = createElement(I18nProvider, { locale, messages: getDictionary(locale) }, element);
  const themed = createElement(ThemeProvider, null, page);
  const asked = createElement(SearchParamsContext.Provider, { value: query }, themed);
  const routed = createElement(PathnameContext.Provider, { value: path }, asked);
  return renderToStaticMarkup(
    createElement(AppRouterContext.Provider, { value: { push() {}, prefetch() {} } }, routed),
  );
}

/** What follows `end` in a piece of HTML; the whole piece without it. */
const after = (piece, end) => (piece.includes(end) ? piece.slice(piece.indexOf(end) + end.length) : piece);

/** An HTML fragment without its scripts: what a reader sees. */
export const withoutScripts = (html) =>
  html
    .split("<script")
    .map((piece) => after(piece, "</script>"))
    .join("");

/** The words of an HTML fragment, without its drawings. */
export const textOf = (html) => {
  const words = html.split("<svg").map((piece) => after(piece, "</svg>"));
  return words
    .join("")
    .split("<")
    .map((piece) => after(piece, ">"))
    .join("")
    .trim();
};

/** The links of an HTML fragment, in order: address, visible text, `aria-current`. */
export const linksOf = (html) =>
  html
    .split("<a ")
    .slice(1)
    .map((rest) => {
      const [attrs] = rest.split(">", 1);
      const inner = rest.slice(attrs.length + 1, rest.indexOf("</a>"));
      return {
        href: /\bhref="([^"]*)"/.exec(attrs)?.[1],
        text: textOf(inner),
        current: /\baria-current="([^"]*)"/.exec(attrs)?.[1],
      };
    });
