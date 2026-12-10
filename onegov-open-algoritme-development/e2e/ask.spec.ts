import { expect, test } from "@playwright/test";

/**
 * Browser acceptance for the global Ask BesluitLens companion:
 * launcher reachability across major routes in both languages, accurate
 * context chips (never a fake default case), general-help grounding and
 * fallback, explicit A/B/both comparison scope, keyboard/focus behaviour,
 * conversation persistence across client-side navigation with strict
 * context scoping, and "opening the dialog sends nothing".
 */
const CASE = "gezag-niet-te-bepalen";
const JOINT = "gezamenlijk-ouderlijk-gezag";

const LAUNCHER_NL = "Vraag het BesluitLens";
const LAUNCHER_EN = "Ask BesluitLens";

function dialog(page: import("@playwright/test").Page) {
  return page.locator(".ask-dialog");
}

test("launcher is reachable on every major NL route with an accurate context chip", async ({ page }) => {
  const routes: { path: string; chip: RegExp | null }[] = [
    { path: "/nl", chip: /Geen voorbeeld gekozen/ },
    { path: "/nl/library", chip: /Geen voorbeeld gekozen/ },
    { path: `/nl/case/${CASE}`, chip: /^Voorbeeld:/ },
    { path: `/nl/case/${CASE}/timeline`, chip: /^Voorbeeld:/ },
    { path: `/nl/case/${CASE}/problem`, chip: /^Voorbeeld:/ },
    { path: `/nl/case/${CASE}/help`, chip: /^Voorbeeld:/ },
    { path: `/nl/review/${CASE}`, chip: /^Voorbeeld:/ },
    { path: "/nl/compare", chip: /Vergelijking/ },
    { path: "/nl/platform", chip: /Geen voorbeeld gekozen/ },
    { path: "/nl/owner", chip: /Geen voorbeeld gekozen/ },
    { path: "/nl/about", chip: /Geen voorbeeld gekozen/ },
  ];
  for (const route of routes) {
    await page.goto(route.path);
    const launcher = page.getByRole("button", { name: LAUNCHER_NL });
    await expect(launcher, `launcher missing on ${route.path}`).toBeVisible();
    await launcher.click();
    await expect(dialog(page)).toBeVisible();
    if (route.chip) {
      await expect(dialog(page).locator(".ask-context .chip").first()).toHaveText(route.chip);
    }
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
  }
});

test("EN launcher and general help: versioned source, honest fallback", async ({ page }) => {
  await page.goto("/en");
  const launcher = page.getByRole("button", { name: LAUNCHER_EN });
  await expect(launcher).toBeVisible();
  await launcher.click();
  const d = dialog(page);
  await expect(d.getByText("No example selected")).toBeVisible();

  // A suggested general question is answered from the versioned help set.
  await d.locator(".companion-suggested button").first().click();
  const turn = d.locator(".turn").first();
  await expect(turn).toBeVisible();
  await expect(turn.getByText(/Reviewed site-help content, version v\d+\.\d+\.\d+/)).toBeVisible();

  // Unknown long question → honest fallback, no invented answer.
  await d.locator("#ask-general-input").fill("qzxjwv kompleet onzin vragen over iets anders hier");
  await d.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(d.getByText(/will not invent an answer/i)).toBeVisible();
  await expect(d.getByRole("link", { name: "Open the example library" })).toBeVisible();
});

test("compare page: no invisible default — the user must choose A, B or both", async ({ page }) => {
  await page.goto("/nl/compare");
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  const d = dialog(page);
  // No explicit sides in the URL → prompt only; no panel, no input, no turns.
  await expect(d.getByText(/Kies op deze pagina eerst twee voorbeelden/)).toBeVisible();
  await expect(d.locator("input")).toHaveCount(0);
  await expect(d.locator(".turn")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // With both sides explicitly chosen, the chooser offers A, B and both.
  await page.goto(`/nl/compare?a=${CASE}&b=${JOINT}`);
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  await expect(d.getByRole("button", { name: /Deel A —/ })).toBeEnabled();
  await expect(d.getByRole("button", { name: /Deel B —/ })).toBeEnabled();
  await d.getByRole("button", { name: "Beide delen" }).click();
  await expect(d.locator("#ask-cmp-both-input")).toBeVisible();
  await expect(d.locator(".ask-context .chip").first()).toHaveText(/Vergelijking: Deel A \+ Deel B/);

  // An answer arrives, grounded in one of the two chosen fixtures.
  await d.locator(".companion-suggested button").first().click();
  await expect(d.locator(".turn").first()).toBeVisible();
});

test("conversation survives client-side navigation and never leaks across contexts", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}`);
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  const d = dialog(page);
  await d.locator(".companion-suggested button").first().click();
  await expect(d.locator(".turn")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Client-side navigation to the library: dialog closes with the route.
  await page.getByRole("link", { name: "Testgevallen" }).first().click();
  await page.waitForURL(/\/nl\/library/);
  await expect(d).toHaveCount(0);

  // Reopen in general context: the case conversation is NOT presented here.
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  await expect(d.locator(".ask-context .chip").first()).toHaveText(/Geen voorbeeld gekozen/);
  await expect(d.locator(".turn")).toHaveCount(0);
  await expect(d.getByText(/Nog geen vraag gesteld/)).toBeVisible();
  await page.keyboard.press("Escape");

  // Back to the same case (history navigation): the conversation is intact.
  await page.goBack();
  await page.waitForURL(new RegExp(`/nl/case/${CASE}`));
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  await expect(d.locator(".turn")).toHaveCount(1);
  await expect(d.locator(".ask-context .chip").first()).toHaveText(new RegExp(`^Voorbeeld:`));
});

test("regression: switching the compare pair never carries the old conversation", async ({ page }) => {
  // Pair 1: ask in scope A (the reproduced cross-pair leak).
  await page.goto(`/nl/compare?a=${CASE}&b=${JOINT}`);
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  const d = dialog(page);
  await d.getByRole("button", { name: /Deel A —/ }).click();
  await d.locator(".companion-suggested button").first().click();
  await expect(d.locator(".turn")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Switch A through the page's own picker (updates ?a=).
  await page.selectOption("#compare-a", JOINT);
  await page.waitForURL(/a=gezamenlijk-ouderlijk-gezag/);

  // Reopen, choose Deel A again: the previous pair's answer must not appear.
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  await d.getByRole("button", { name: /Deel A —/ }).click();
  await expect(d.locator(".turn")).toHaveCount(0);
  await expect(d.getByText(/Nog geen vraag gesteld/)).toBeVisible();
  await page.keyboard.press("Escape");

  // Returning to the original pair restores its conversation (same key).
  await page.goBack();
  await page.waitForURL(new RegExp(`a=${CASE}`));
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  await d.getByRole("button", { name: /Deel A —/ }).click();
  await expect(d.locator(".turn")).toHaveCount(1);
});

test("keyboard: Enter opens, focus moves into the dialog, Escape closes and restores focus", async ({ page }) => {
  await page.goto("/nl");
  const launcher = page.getByRole("button", { name: LAUNCHER_NL });
  await launcher.focus();
  await page.keyboard.press("Enter");
  const d = dialog(page);
  await expect(d).toBeVisible();
  await expect(d.getByRole("button", { name: "Sluiten" })).toBeFocused();
  // Tab stays inside the dialog (trap): many tabs never reach the page behind.
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press("Tab");
    const inDialog = await page.evaluate(() => {
      const dialogEl = document.querySelector(".ask-dialog");
      return Boolean(dialogEl && document.activeElement && dialogEl.contains(document.activeElement));
    });
    expect(inDialog, `focus escaped the dialog after tab ${i + 1}`).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(d).toHaveCount(0);
  await expect(launcher).toBeFocused();
});

test("mobile viewport: launcher visible, dialog fits without covering the header", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nl");
  const launcher = page.getByRole("button", { name: LAUNCHER_NL });
  await expect(launcher).toBeVisible();
  const box = await launcher.boundingBox();
  expect(box).not.toBeNull();
  // Bottom-right, inside the viewport, below the header area.
  expect(box!.y).toBeGreaterThan(100);
  expect(box!.x + box!.width).toBeLessThanOrEqual(390);
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  await launcher.click();
  const d = dialog(page);
  await expect(d).toBeVisible();
  await expect(d.getByRole("button", { name: "Sluiten" })).toBeVisible();
});

test("opening the dialog performs no network requests (nothing auto-sent)", async ({ page }) => {
  const apiCalls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) apiCalls.push(`${request.method()} ${request.url()}`);
  });
  await page.goto(`/nl/case/${CASE}`);
  await page.getByRole("button", { name: LAUNCHER_NL }).click();
  await expect(dialog(page)).toBeVisible();
  // Browse the dialog without submitting anything.
  await expect(dialog(page).locator(".companion-suggested button").first()).toBeVisible();
  expect(apiCalls).toEqual([]);
});
