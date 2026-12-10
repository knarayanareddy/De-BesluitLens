import { expect, test } from "@playwright/test";

/**
 * W6 acceptance: switching the R08 illustration changes the resident-sentence
 * panel and the owner draft, and every part of it is labelled as an
 * illustration — nothing is sent, no term is proposed.
 */

const ZORG = "zorgtoeslag-voorschot-2026";
const GEZAG = "gezamenlijk-ouderlijk-gezag";

test("zorg owner: the R08 gap, from before to after, changes panel and draft", async ({ page }) => {
  await page.goto(`/nl/owner?case=${ZORG}`);
  const panel = page.getByTestId("gap-delta-panel");
  await expect(page.getByRole("heading", { name: "Eén gat, van voor naar na" })).toBeVisible();
  await expect(panel).toHaveAttribute("data-on", "false");
  await expect(page.getByTestId("gap-delta-before")).toContainText("handboek Toeslagen");
  await expect(page.getByTestId("gap-delta-after")).toHaveCount(0);
  await expect(page.getByTestId("gap-delta-off")).toBeVisible();
  // skeleton: four questions, shown either way
  await expect(page.getByTestId("gap-delta-skeleton").locator("li")).toHaveCount(4);
  await expect(page.getByTestId("gap-delta-panel").locator("xpath=..")).toContainText("objection_procedure");

  // the draft does not carry a proposal while the illustration is off
  const draft = page.locator("#owner-draft");
  expect(await draft.inputValue()).not.toContain("VOORSTEL");

  await page.getByTestId("gap-delta-toggle").check();
  await expect(panel).toHaveAttribute("data-on", "true");
  await expect(page.getByTestId("gap-delta-after")).toContainText("[inhoud van objection_procedure]");
  await expect(page.getByTestId("gap-delta-off")).toHaveCount(0);
  // … and now it does, labelled as ours and unsent
  const withProposal = await draft.inputValue();
  expect(withProposal).toContain("VOORSTEL — illustratie, niet van de eigenaar");
  expect(withProposal).toContain("niets verstuurd");
  expect(withProposal).not.toMatch(/zes weken|binnen \d+/i);

  await page.getByTestId("gap-delta-toggle").uncheck();
  await expect(panel).toHaveAttribute("data-on", "false");
  expect(await draft.inputValue()).not.toContain("VOORSTEL");
});

test("gezag owner: the same panel is tied to the objection what-if", async ({ page }) => {
  await page.goto(`/nl/owner?case=${GEZAG}`);
  const panel = page.getByTestId("gap-delta-panel");
  await expect(panel).toHaveAttribute("data-on", "false");
  await expect(page.getByTestId("gap-delta-before")).toContainText("formele bezwaarroute");

  await page.getByLabel(/Voeg een route voor inwoners toe/).check();
  await expect(panel).toHaveAttribute("data-on", "true");
  await expect(page.getByTestId("gap-delta-after")).toBeVisible();
  // the existing what-if marks itself as a simulation; the proposal inherits it
  await expect(page.getByText(/Wat-als actief/)).toBeVisible();
});
