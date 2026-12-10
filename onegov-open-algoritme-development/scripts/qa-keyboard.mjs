#!/usr/bin/env node
/**
 * Automated keyboard QA (manual, NOT in CI). Not a screen-reader or user test.
 *
 * Run against a running production server (npx next start -p 3180):
 *   BASE_URL=http://localhost:3180 node scripts/qa-keyboard.mjs
 *
 * For each route: press Tab up to 60 times and record every focused element
 * (tag, role, accessible name approximation, visible focus indication, hidden
 * state). Then check the companion launcher dialog: opens with Enter, traps
 * Tab / Shift+Tab, closes with Escape, and returns focus to the launcher.
 *
 * Exit code 1 when any check fails. Failures list selectors.
 */
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3180";
const ROUTES = [
  "/nl",
  "/nl/case/gezag-niet-te-bepalen",
  "/nl/owner",
  "/nl/platform",
  "/en/case/zorgtoeslag-voorschot-2026",
];
const MAX_TABS = 60;

/** Runs in the page: describe the currently focused element. */
const describeActive = () => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) {
    return { none: true };
  }
  const cssPath = (node) => {
    const parts = [];
    let n = node;
    while (n && n.nodeType === 1 && parts.length < 6) {
      let part = n.tagName.toLowerCase();
      if (n.id) {
        part += `#${CSS.escape(n.id)}`;
        parts.unshift(part);
        break;
      }
      const cls = [...n.classList].slice(0, 2).map((c) => `.${CSS.escape(c)}`).join("");
      part += cls;
      parts.unshift(part);
      n = n.parentElement;
    }
    return parts.join(" > ");
  };
  const nameOf = (node) => {
    const aria = node.getAttribute("aria-label");
    if (aria && aria.trim()) return aria.trim();
    const lb = node.getAttribute("aria-labelledby");
    if (lb) {
      const t = lb
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.innerText ?? "")
        .join(" ")
        .trim();
      if (t) return t;
    }
    if (["INPUT", "TEXTAREA", "SELECT"].includes(node.tagName)) {
      if (node.id) {
        const lbl = document.querySelector(`label[for="${CSS.escape(node.id)}"]`);
        if (lbl && lbl.innerText.trim()) return lbl.innerText.trim();
      }
      const wrap = node.closest("label");
      if (wrap && wrap.innerText.trim()) return wrap.innerText.trim();
      if (node.placeholder) return node.placeholder;
      if (node.title) return node.title;
      if (node.type === "submit" || node.type === "button") return node.value || "";
      return "";
    }
    const text = (node.innerText || "").trim();
    if (text) return text;
    const img = node.querySelector("img[alt], svg[aria-label], svg title");
    if (img) return img.getAttribute("alt") || img.getAttribute("aria-label") || img.textContent || "";
    return node.getAttribute("title") || "";
  };
  const rect = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const hiddenAncestor = (() => {
    let n = el;
    while (n) {
      if (n.hidden || getComputedStyle(n).display === "none") return true;
      n = n.parentElement;
    }
    return false;
  })();
  const ariaHiddenAncestor = Boolean(el.closest('[aria-hidden="true"]'));
  const outlineVisible = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
  const shadowVisible = cs.boxShadow && cs.boxShadow !== "none";
  return {
    none: false,
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute("role") || el.tagName.toLowerCase(),
    name: nameOf(el).replace(/\s+/g, " ").slice(0, 80),
    href: el.getAttribute("href"),
    selector: cssPath(el),
    rect: { w: Math.round(rect.width), h: Math.round(rect.height), x: Math.round(rect.x), y: Math.round(rect.y) },
    hidden: hiddenAncestor || rect.width === 0 || rect.height === 0 || cs.visibility === "hidden",
    ariaHiddenAncestor,
    focusIndicator: outlineVisible ? "outline" : shadowVisible ? "box-shadow" : "none",
    outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
    boxShadow: cs.boxShadow,
    inDialog: Boolean(el.closest('[role="dialog"]')),
  };
};

const failures = [];
const fail = (route, check, detail) => failures.push({ route, check, ...detail });

async function active(page) {
  return page.evaluate(describeActive);
}

/** Tab walk for one route. */
async function walk(page, route) {
  await page.goto(`${BASE}${route}`, { waitUntil: "load" });
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => document.activeElement?.blur?.());
  const stops = [];
  for (let i = 1; i <= MAX_TABS; i++) {
    await page.keyboard.press("Tab");
    const info = await active(page);
    if (info.none) {
      stops.push({ i, none: true });
      continue;
    }
    stops.push({ i, ...info });
  }
  return stops;
}

async function checkRoute(browser, route) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e.message).slice(0, 200)));
  const stops = await walk(page, route);
  const real = stops.filter((s) => !s.none);

  // 1. skip link is first focusable
  const first = real[0];
  if (!first || first.href !== "#main") {
    fail(route, "skip-link-first", { got: first ? `${first.tag} ${first.selector} "${first.name}"` : "nothing focused" });
  }
  // 2. every focusable element has an accessible name
  for (const s of real) {
    if (!s.name) fail(route, "unnamed-focusable", { selector: s.selector, tag: s.tag, stop: s.i });
  }
  // 3. never focus a hidden or aria-hidden element
  for (const s of real) {
    if (s.hidden) fail(route, "focus-on-hidden", { selector: s.selector, stop: s.i });
    if (s.ariaHiddenAncestor) fail(route, "focus-in-aria-hidden", { selector: s.selector, stop: s.i });
  }
  // 4. visible focus indication
  const noIndicator = real.filter((s) => s.focusIndicator === "none");
  for (const s of noIndicator) fail(route, "no-visible-focus", { selector: s.selector, name: s.name, stop: s.i });

  const launcherStop = real.find((s) => s.selector.includes("ask-launcher"));
  const summary = {
    route,
    tabStops: real.length,
    launcherReachedByTab: Boolean(launcherStop),
    launcherStop: launcherStop?.i ?? null,
    pageErrors,
    sequence: real.map((s) => `${s.i}:${s.tag}${s.href ? `[${s.href}]` : ""} "${s.name}" focus=${s.focusIndicator}`),
  };

  // 5. companion dialog keyboard behaviour (launcher focused by Tab, or by
  // script if the 60-stop walk did not reach it, which is recorded).
  await dialogChecks(page, route, summary);
  await context.close();
  return summary;
}

async function dialogChecks(page, route, summary) {
  const launcher = page.locator(".ask-launcher");
  if ((await launcher.count()) !== 1) {
    fail(route, "launcher-missing", { count: await launcher.count() });
    return;
  }
  // Put focus on the launcher without a mouse. Tab-walk result is already recorded above.
  await launcher.focus();
  const focusedOk = await page.evaluate(() => document.activeElement?.classList.contains("ask-launcher"));
  if (!focusedOk) fail(route, "launcher-not-focusable", {});
  await page.keyboard.press("Enter");
  const dialog = page.locator('[role="dialog"]');
  try {
    await dialog.first().waitFor({ state: "visible", timeout: 3000 });
  } catch {
    fail(route, "dialog-not-opened-by-enter", {});
    return;
  }
  const insideOnOpen = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
  if (!insideOnOpen) fail(route, "focus-not-moved-into-dialog", { active: await active(page) });

  // Trap: 30 forward Tabs and 30 backward Shift+Tabs must all stay in the dialog.
  let escapes = 0;
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
    if (!inside) escapes++;
  }
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Shift+Tab");
    const inside = await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]')));
    if (!inside) escapes++;
  }
  if (escapes) fail(route, "focus-trap-leaks", { count: escapes });

  // Escape closes and returns focus to the launcher.
  await page.keyboard.press("Escape");
  const closed = await dialog
    .first()
    .waitFor({ state: "detached", timeout: 3000 })
    .then(() => true)
    .catch(() => false);
  if (!closed) fail(route, "escape-did-not-close", {});
  const back = await page.evaluate(() => document.activeElement?.classList.contains("ask-launcher"));
  if (!back) fail(route, "focus-not-returned-to-launcher", { active: await active(page) });
  summary.dialog = { opened: true, closedByEscape: closed, focusReturnedToLauncher: Boolean(back) };
}

const browser = await chromium.launch();
const results = [];
try {
  for (const route of ROUTES) {
    results.push(await checkRoute(browser, route));
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ base: BASE, maxTabs: MAX_TABS, routes: results, failures }, null, 2));
const counts = {};
for (const f of failures) counts[f.check] = (counts[f.check] ?? 0) + 1;
console.error(`qa-keyboard: ${ROUTES.length} routes, ${failures.length} failure(s)`, counts);
process.exit(failures.length ? 1 : 0);
