#!/usr/bin/env node
/**
 * Automated language-marking QA (manual, NOT in CI). Covers QA finding F-3
 * (WCAG 3.1.2: Dutch source text on English pages must carry lang="nl").
 *
 * Run against a running production server (npx next start -p 3172):
 *   BASE_URL=http://localhost:3172 node scripts/qa-lang.mjs
 *   BASE_URL=... node scripts/qa-lang.mjs --verbose     (list every hit)
 *
 * For each route, counts visible text nodes that contain at least two Dutch
 * function words (de, het, een, niet, wordt, voor, met, van, zijn, geen) and
 * are NOT inside a [lang="nl"] ancestor. Option labels count when their
 * <select> is visible. This is a heuristic: it reports, it does not judge.
 *   MIN_HITS=1 BASE_URL=... node scripts/qa-lang.mjs   (looser: any Dutch function word)
 * Exit code is always 0.
 */
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3172";
const VERBOSE = process.argv.includes("--verbose");
const MIN_HITS = Number(process.env.MIN_HITS ?? 2);
const ROUTES = [
  "/en/case/gezag-niet-te-bepalen",
  "/en/case/gezag-niet-te-bepalen?view=evidence",
  "/en/case/gezag-niet-te-bepalen?view=why",
  "/en/review/gezag-niet-te-bepalen",
  "/en/compare",
  "/en/owner",
  "/en/case/zorgtoeslag-voorschot-2026",
  "/en/case/zorgtoeslag-voorschot-2026?view=why",
  "/en/case/zorgtoeslag-voorschot-2026?view=evidence",
  "/en/review/zorgtoeslag-voorschot-2026",
  "/en/compare?a=zorgtoeslag-voorschot-2026&b=gezag-niet-te-bepalen",
  "/en/owner?case=zorgtoeslag-voorschot-2026",
  // non-curated case (added after the first baseline; compare only the 12 routes above)
  "/en/case/bevoegdheid-tot-gezag-11",
  "/en/case/bevoegdheid-tot-gezag-11?view=evidence",
  "/en/case/bevoegdheid-tot-gezag-11/timeline",
];

/** Runs in the page: collect visible, non-nl text nodes with >=2 Dutch function words. */
const scan = (minHits) => {
  const FN = new Set(["de", "het", "een", "niet", "wordt", "voor", "met", "van", "zijn", "geen"]);
  const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);
  const visible = (el) => {
    const host = el.closest("option") ? el.closest("select") : el;
    if (!host) return false;
    if (host.checkVisibility) return host.checkVisibility({ visibilityProperty: true });
    return host.getClientRects().length > 0;
  };
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || SKIP.has(el.tagName)) continue;
    const text = node.textContent.replace(/\s+/g, " ").trim();
    if (!text) continue;
    const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
    const hits = words.filter((w) => FN.has(w)).length;
    if (hits < minHits) continue;
    if (el.closest('[lang="nl"]')) continue;
    if (!visible(el)) continue;
    out.push({ text: text.slice(0, 140), tag: el.tagName.toLowerCase(), hits });
  }
  return out;
};

const browser = await chromium.launch();
const context = await browser.newContext({ locale: "en-GB" });
const page = await context.newPage();
let total = 0;
const unique = new Set();
for (const route of ROUTES) {
  const res = await page.goto(`${BASE}${route}`, { waitUntil: "load" });
  await page.waitForLoadState("networkidle").catch(() => {});
  const status = res?.status() ?? 0;
  const hits = await page.evaluate(scan, MIN_HITS);
  total += hits.length;
  hits.forEach((h) => unique.add(h.text));
  console.log(`${status} ${hits.length.toString().padStart(4)}  ${route}`);
  if (VERBOSE) hits.forEach((h) => console.log(`        <${h.tag}> ${h.text}`));
}
await browser.close();
console.log(`\nTOTAL text-node hits: ${total}  unique strings: ${unique.size}  routes: ${ROUTES.length}`);
