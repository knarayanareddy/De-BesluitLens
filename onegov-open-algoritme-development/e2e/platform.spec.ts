import { expect, test } from "@playwright/test";

/**
 * The platform page's trace table must name the real origin of each step:
 * register, rule, data and outcome are read from a public artefact; the sentence
 * steps are derived here; the break is absent.
 */
test("platform trace table labels each step with its actual basis", async ({ page }) => {
  await page.goto("/nl/platform");
  const table = page.getByRole("table").filter({
    has: page.getByRole("columnheader", { name: "Herkomst", exact: true }),
  });
  await expect(table).toHaveCount(1);
  const rows = table.getByRole("row");
  // header row, then the seven steps in order
  await expect(rows).toHaveCount(8);
  const expected = [
    "Gelezen uit een openbaar artefact", // register field
    "Gelezen uit een openbaar artefact", // rule
    "Gelezen uit een openbaar artefact", // data
    "Gelezen uit een openbaar artefact", // outcome
    "Hier afgeleid", // sentence template
    "Hier afgeleid", // what the resident reads
    "Afwezig", // the break
  ];
  for (let i = 0; i < expected.length; i++) {
    await expect(rows.nth(i + 1).locator("td")).toHaveText(expected[i]);
  }
  await expect(rows.nth(1)).toContainText("Registerveld");
  await expect(rows.nth(2)).toContainText("Regel");
  await expect(rows.nth(5)).toContainText("Zin");
  await expect(rows.nth(6)).toContainText("Wat de inwoner leest");
});
