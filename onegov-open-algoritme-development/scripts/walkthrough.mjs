/**
 * Browser walkthrough with screenshots (independent review of PR #13).
 *
 * Captures the resident/owner/help/compare/export journeys in BOTH languages
 * against a running build, as review evidence that the pages render the
 * reviewed content (advance-decision framing, four-state owner legend, local
 * gap draft, corrected source URLs, help links).
 *
 * Usage: WALK_BASE=http://localhost:3000 node scripts/walkthrough.mjs
 * Output: docs/walkthrough/*.png (relative to the repository root)
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

// Same browser resolution as the e2e suite (.e2e-browser.json from
// e2e/prepare-browser.mjs) so this runs in bare containers too.
const browserCfg = existsSync(".e2e-browser.json")
  ? JSON.parse(readFileSync(".e2e-browser.json", "utf8"))
  : {};

const BASE = process.env.WALK_BASE ?? "http://localhost:3000";
const OUT = path.resolve(process.cwd(), "../docs/walkthrough"); // repo root docs/
mkdirSync(OUT, { recursive: true });

const ZORG = "zorgtoeslag-voorschot-2026";
const GEZAG = "gezag-niet-te-bepalen";

const shots = [];

async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  // The site banner is fixed: capture from the top so it sits at the top of the
  // full-page image instead of wherever the last click scrolled to.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, fullPage: true, animations: "disabled" });
  shots.push(name);
  console.log(`✓ ${name}`);
}

async function ask(page, question, { clickSuggested } = {}) {
  if (clickSuggested) {
    await page.locator(".companion-suggested button", { hasText: clickSuggested }).first().click();
  } else {
    await page.locator("#companion-input").fill(question);
    await page.getByRole("button", { name: /^Vragen$|^Ask$/ }).click();
  }
  await page.locator(".turn").first().waitFor({ timeout: 15000 });
}

const journeys = {
  nl: [
    ["gezag-overview", `/nl/case/${GEZAG}`, null],
    ["gezag-ask", `/nl/case/${GEZAG}?view=ask`, (p) => ask(p, "Wat is hier precies onzeker?")],
    ["zorg-overview", `/nl/case/${ZORG}`, null],
    ["zorg-why", `/nl/case/${ZORG}?view=why`, null],
    [
      "zorg-ask-review-question",
      `/nl/case/${ZORG}?view=ask`,
      (p) => ask(p, null, { clickSuggested: "Waarom kan mijn toeslag later veranderen?" }),
    ],
    [
      "zorg-ask-timing",
      `/nl/case/${ZORG}?view=ask`,
      (p) => ask(p, null, { clickSuggested: "Wanneer komt de definitieve berekening?" }),
    ],
    [
      "zorg-ask-income",
      `/nl/case/${ZORG}?view=ask`,
      (p) => ask(p, null, { clickSuggested: "Hoe kan ik mijn inkomen corrigeren?" }),
    ],
    ["compare", `/nl/compare?a=${ZORG}&b=${GEZAG}`, null],
    ["zorg-help", `/nl/case/${ZORG}/help`, null],
    ["zorg-owner-four-states-gap", `/nl/owner?case=${ZORG}`, null],
    ["zorg-export-json", `/api/evidence/${ZORG}`, null],
  ],
  en: [
    ["gezag-overview", `/en/case/${GEZAG}`, null],
    ["gezag-ask", `/en/case/${GEZAG}?view=ask`, (p) => ask(p, "What is uncertain here?")],
    ["zorg-overview", `/en/case/${ZORG}`, null],
    ["zorg-why", `/en/case/${ZORG}?view=why`, null],
    [
      "zorg-ask-review-question",
      `/en/case/${ZORG}?view=ask`,
      (p) => ask(p, null, { clickSuggested: "Why can my allowance change later?" }),
    ],
    [
      "zorg-ask-timing",
      `/en/case/${ZORG}?view=ask`,
      (p) => ask(p, null, { clickSuggested: "When does the definitive calculation follow?" }),
    ],
    [
      "zorg-ask-income",
      `/en/case/${ZORG}?view=ask`,
      (p) => ask(p, null, { clickSuggested: "How can I correct my income?" }),
    ],
    ["compare", `/en/compare?a=${ZORG}&b=${GEZAG}`, null],
    ["zorg-help", `/en/case/${ZORG}/help`, null],
    ["zorg-owner-four-states-gap", `/en/owner?case=${ZORG}`, null],
    ["zorg-export-json", `/api/evidence/${ZORG}`, null],
  ],
};

const browser = await chromium.launch({
  ...(browserCfg.exe ? { executablePath: browserCfg.exe } : {}),
  env: { ...process.env, ...(browserCfg.libs ? { LD_LIBRARY_PATH: browserCfg.libs } : {}) },
});
let failed = 0;
try {
  for (const [lang, steps] of Object.entries(journeys)) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
    for (const [name, url, action] of steps) {
      try {
        await page.goto(`${BASE}${url}`, { waitUntil: "networkidle", timeout: 30000 });
        if (action) await action(page);
        await shot(page, `${lang}-${name}`);
      } catch (err) {
        failed += 1;
        console.error(`✗ ${lang}-${name}: ${err.message}`);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}

console.log(`\n${shots.length} screenshots written to ${OUT}${failed ? ` (${failed} failed)` : ""}`);
process.exit(failed ? 1 : 0);
