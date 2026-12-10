import { nl, type Dict } from "./dict/nl";
import { en } from "./dict/en";
import type { Lang } from "./evidence/types";

export const DICTS: Record<Lang, Dict> = { nl, en };
export const DEFAULT_LANG: Lang = "nl";

export function isLang(v: string | undefined | null): v is Lang {
  return v === "nl" || v === "en";
}
export function getDict(lang: Lang): Dict {
  return DICTS[lang];
}

/** `fmt("{n} of {m}", { n: 1, m: 2 })` */
export function fmt(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));
}

/** Flatten a dictionary to dotted keys (arrays by index). Used by the key-parity test. */
export function flattenKeys(obj: unknown, prefix = ""): string[] {
  if (typeof obj === "string") return [prefix];
  if (Array.isArray(obj)) return obj.flatMap((v, i) => flattenKeys(v, `${prefix}[${i}]`));
  if (obj && typeof obj === "object")
    return Object.entries(obj).flatMap(([k, v]) => flattenKeys(v, prefix ? `${prefix}.${k}` : k));
  return [prefix];
}

/**
 * Switch the language of a path while preserving the rest of the route, the query string and the hash.
 * `/nl/case/foo/problem?step=2#x` → `/en/case/foo/problem?step=2#x`
 */
export function switchLangPath(pathname: string, target: Lang, search = "", hash = ""): string {
  const parts = pathname.split("/");
  if (parts[1] === "nl" || parts[1] === "en") parts[1] = target;
  else parts.splice(1, 0, target);
  const path = parts.join("/") || `/${target}`;
  const s = search && !search.startsWith("?") ? `?${search}` : search;
  const h = hash && !hash.startsWith("#") ? `#${hash}` : hash;
  return `${path}${s}${h}`;
}

/** The case slug in a path like /nl/case/<slug>/…, /nl/review/<slug>, or ?case=<slug>. */
export function caseSlugFromPath(pathname: string, search = ""): string | null {
  const m = pathname.match(/^\/(?:nl|en)\/(?:case|review)\/([^/]+)/);
  if (m) return decodeURIComponent(m[1]);
  const q = new URLSearchParams(search).get("case");
  return q;
}

export const routes = {
  home: (l: Lang) => `/${l}`,
  resident: (l: Lang, slug: string, view?: string) => `/${l}/case/${slug}${view ? `?view=${view}` : ""}`,
  timeline: (l: Lang, slug: string) => `/${l}/case/${slug}/timeline`,
  problem: (l: Lang, slug: string, path?: string) =>
    `/${l}/case/${slug}/problem${path ? `?path=${path}` : ""}`,
  help: (l: Lang, slug: string) => `/${l}/case/${slug}/help`,
  reviewer: (l: Lang, slug: string) => `/${l}/review/${slug}`,
  owner: (l: Lang, slug?: string) => `/${l}/owner${slug ? `?case=${slug}` : ""}`,
  trace: (slug: string, download = true) => `/api/trace/${encodeURIComponent(slug)}${download ? "?download=1" : ""}`,
  platform: (l: Lang) => `/${l}/platform`,
  library: (l: Lang) => `/${l}/library`,
  compare: (l: Lang, a?: string, b?: string) =>
    `/${l}/compare${a ? `?a=${encodeURIComponent(a)}${b ? `&b=${encodeURIComponent(b)}` : ""}` : ""}`,
  about: (l: Lang) => `/${l}/about`,
  api: (slug: string) => `/api/evidence/${slug}`,
};
