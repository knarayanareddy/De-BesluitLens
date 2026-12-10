import { expect, test } from "@playwright/test";

/**
 * W5 acceptance: the trace is exported, it is the same chain the resident sees,
 * and the platform states the audit contract without claiming one.
 */

const CASE = "gezamenlijk-ouderlijk-gezag";

test("trace API: seven ordered steps, an absent break, and no audit claim", async ({ request }) => {
  const res = await request.get(`/api/trace/${CASE}`);
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  expect(json.schema).toBe("besluitlens.motivering-trace");
  expect(json.schemaVersion).toBe("0.2.0");
  expect(json.steps.map((s: { id: string }) => s.id)).toEqual([
    "register_field",
    "rule",
    "data",
    "outcome",
    "template",
    "sentence",
    "break",
  ]);
  const last = json.steps[6];
  expect(last.basis).toBe("absent");
  expect(last.refs.executionTrace).toBe("absent");
  // the hash identifies the content; the notice says what it is not
  expect(json.integrity.contentHash).toMatch(/^[0-9a-f]{64}$/);
  expect(json.integrity.note).toMatch(/not proof/i);
  expect(json.notice).toMatch(/nothing here is LDV-conformant/i);

  // deterministic: a second call gives the same content hash
  const again = await (await request.get(`/api/trace/${CASE}`)).json();
  expect(again.integrity.contentHash).toBe(json.integrity.contentHash);

  const missing = await request.get("/api/trace/bestaat-niet-123");
  expect(missing.status()).toBe(404);
});

test("trace API: download carries an attachment filename", async ({ request }) => {
  const res = await request.get(`/api/trace/${CASE}?download=1`);
  expect(res.ok()).toBeTruthy();
  expect(res.headers()["content-disposition"]).toContain(`besluitlens-${CASE}.trace.json`);
});

test("resident evidence tab shows the seven-step trace and links the download", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}?view=evidence`);
  const table = page.getByTestId("trace-table");
  await expect(table).toBeVisible();
  await expect(table.locator("tbody tr")).toHaveCount(7);
  // the origins are labelled, and the break is marked as absent
  await expect(table.getByText("Gelezen uit een openbaar artefact").first()).toBeVisible();
  await expect(table.getByText("Hier afgeleid").first()).toBeVisible();
  await expect(table.locator('tr[data-basis="absent"]')).toHaveCount(1);
  await expect(table.getByText("Hier stopt het spoor")).toBeVisible();
  // the sentence step is the same sentence the Why tab shows
  await page.goto(`/nl/case/${CASE}?view=why`);
  const sentence = await page.getByTestId("reason-sentence").innerText();
  await page.goto(`/nl/case/${CASE}?view=evidence`);
  await expect(page.getByTestId("trace-table")).toContainText(sentence.slice(0, 60));
  // and the download link points at the API
  await expect(page.getByRole("link", { name: /Herkomst downloaden/ })).toHaveAttribute("href", `/api/trace/${CASE}?download=1`);
});

test("platform: the method table and the audit contract, with no conformance claim", async ({ page }) => {
  await page.goto("/nl/platform");
  await expect(page.getByRole("heading", { name: "Herkomst van de zin en auditcontract" })).toBeVisible();
  const contract = page.getByTestId("audit-contract");
  await expect(contract).toBeVisible();
  await expect(contract.locator("tbody tr")).toHaveCount(6);
  await expect(contract.getByText("Afwezig")).toHaveCount(3);
  await expect(page.getByText(/LDV-vormig is niet hetzelfde als LDV-conform/)).toBeVisible();
  // the page never claims conformance
  const body = await page.locator("body").innerText();
  expect(body).not.toMatch(/is LDV-conform|voldoet aan LDV|LDV-conformant system/i);
});

test("W11 exports: envelope and LDV-shaped lines, both labelled", async ({ request }) => {
  const env = await (await request.get(`/api/envelope/${CASE}`)).json();
  expect(env.schema).toBe("besluitlens.explanation-envelope");
  expect(env.algorithm.executed).toBe(false);
  expect(env.objectionRoute.establishedHere).toBe(false);
  expect(env.organisation.lars).toBe("61781447");
  expect(env.data.length).toBeGreaterThan(0);

  const ldv = await (await request.get(`/api/ldv/${CASE}`)).json();
  expect(ldv.schema).toBe("besluitlens.ldv-shaped-log");
  expect(ldv.standard.conformant).toBe(false);
  expect(ldv.label.nl).toMatch(/niet LDV-conform/i);
  expect(ldv.lines.every((l: { simulated: boolean }) => l.simulated)).toBe(true);

  expect((await request.get("/api/envelope/bestaat-niet-123")).status()).toBe(404);
  expect((await request.get("/api/ldv/bestaat-niet-123")).status()).toBe(404);
});
