import { expect, test } from "@playwright/test";

/**
 * Reviewer-mode assistant (keyless default run): the reviewer workspace offers
 * the assistant with its own label, and a "what more can I do" question gets
 * the checklist built from the package — not the curated no-match card. The
 * resident view never shows the reviewer label.
 */
const CASE = "gezag-niet-te-bepalen";
const LABEL_NL = "Beoordelaarsassistent (voor behandelaars en experts)";
const CHECKLIST_CHIP_NL = "Checklist (geen AI-sleutel; opgebouwd uit het pakket)";
const QUESTION_NL = "Wat kan ik nog meer doen om de uitleg beter of completer te maken?";

test("reviewer workspace answers a 'what more' question with the package checklist", async ({ page }) => {
  await page.goto(`/nl/review/${CASE}`);
  await expect(page.getByText(LABEL_NL)).toBeVisible();

  await page.locator("#reviewer-companion-input").fill(QUESTION_NL);
  await page.locator(".companion-form").getByRole("button", { name: "Vragen" }).click();

  const turn = page.locator("#reviewer-companion-title").locator("xpath=ancestor::section").locator("li.turn").first();
  await expect(turn).toBeVisible();
  await expect(turn.getByText(CHECKLIST_CHIP_NL)).toBeVisible();
  // the checklist names the unverified facts by count and cites their ids
  await expect(turn.getByText(/11 feiten zijn niet geverifieerd/)).toBeVisible();
  await expect(turn.getByText("Bron: fact-8, src-fixture")).toBeVisible();
  // and it is not the curated no-match card
  await expect(turn.getByText("Geen passend antwoord")).toHaveCount(0);
});

test("the resident view never shows the reviewer assistant label", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}`);
  await expect(page.getByText(LABEL_NL)).toHaveCount(0);
});
