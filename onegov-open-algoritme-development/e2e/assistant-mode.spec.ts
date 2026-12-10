import { expect, test } from "@playwright/test";

/**
 * Assistant mode by route (keyless default run). On the reviewer workspace the
 * floating launcher leads to the embedded reviewer assistant instead of the
 * resident-scope dialog; on every other page it still opens the resident dialog.
 */
const CASE = "gezag-niet-te-bepalen";
const REVIEWER_LABEL_EN = "Reviewer assistant (for case handlers and experts)";
const REVIEWER_LABEL_NL = "Beoordelaarsassistent (voor behandelaars en experts)";
const LAUNCHER_REVIEWER_EN = "Ask the reviewer assistant";
const LAUNCHER_REVIEWER_NL = "Vraag de beoordelaarsassistent";
const LAUNCHER_EN = "Ask BesluitLens";
const CHECKLIST_CHIP_EN = "Checklist (no AI key; built from the package)";
const QUESTION_EN = "What is missing from this explanation?";

test("EN reviewer page: launcher moves focus to the reviewer assistant, no resident dialog", async ({ page }) => {
  await page.goto(`/en/review/${CASE}`);
  await expect(page.getByText(REVIEWER_LABEL_EN)).toBeVisible();

  const launcher = page.getByRole("button", { name: LAUNCHER_REVIEWER_EN });
  await expect(launcher).toBeVisible();
  await launcher.click();

  await expect(page.locator("#reviewer-companion-input")).toBeFocused();
  await expect(page.locator("#reviewer-companion-input")).toBeInViewport();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".ask-dialog")).toHaveCount(0);
  await expect(page.locator("#reviewer-companion-title").locator("xpath=ancestor::section")).toContainText(
    REVIEWER_LABEL_EN,
  );
});

test("NL reviewer page: launcher moves focus to the reviewer assistant, no resident dialog", async ({ page }) => {
  await page.goto(`/nl/review/${CASE}`);
  await expect(page.getByText(REVIEWER_LABEL_NL)).toBeVisible();

  const launcher = page.getByRole("button", { name: LAUNCHER_REVIEWER_NL });
  await expect(launcher).toBeVisible();
  await launcher.click();

  await expect(page.locator("#reviewer-companion-input")).toBeFocused();
  await expect(page.locator("#reviewer-companion-input")).toBeInViewport();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".ask-dialog")).toHaveCount(0);
});

test("resident case page: launcher still opens the resident dialog without the reviewer label", async ({ page }) => {
  await page.goto(`/en/case/${CASE}`);
  const launcher = page.getByRole("button", { name: LAUNCHER_EN });
  await expect(launcher).toBeVisible();
  await launcher.click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  // Keyless: nothing is sent to an AI provider; the resident dialog is scoped
  // to the example in the URL and never shows the reviewer assistant.
  await expect(dialog.locator(".ask-context .chip").first()).toHaveText(/^Example:/);
  await expect(dialog.getByText(REVIEWER_LABEL_EN)).toHaveCount(0);
  await expect(page.locator(".ask-dialog")).toBeVisible();
});

test("reviewer assistant answers 'what is missing' with the package checklist (keyless)", async ({ page }) => {
  await page.goto(`/en/review/${CASE}`);
  await expect(page.getByText(REVIEWER_LABEL_EN)).toBeVisible();

  await page.getByRole("button", { name: LAUNCHER_REVIEWER_EN }).click();
  await expect(page.locator("#reviewer-companion-input")).toBeFocused();
  await page.locator("#reviewer-companion-input").fill(QUESTION_EN);
  await page.locator(".companion-form").getByRole("button", { name: "Ask", exact: true }).click();

  const turn = page.locator("#reviewer-companion-title").locator("xpath=ancestor::section").locator("li.turn").first();
  await expect(turn).toBeVisible();
  await expect(turn.getByText(CHECKLIST_CHIP_EN)).toBeVisible();
});
