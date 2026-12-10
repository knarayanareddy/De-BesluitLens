import { expect, test, type Page, type Route } from "@playwright/test";

/**
 * Cloud-mode acceptance (E2E_CLOUD=1): the server runs with dummy provider
 * keys so the optional flags are on, fake media devices make MediaRecorder
 * work headless, and EVERY provider call is mocked with page.route inside
 * the browser — no live service is ever contacted from this suite.
 *
 * Covers: the disclosure gate (confirm/cancel per feature), AI questions
 * through the mocked provider with graceful curated fallback, cloud
 * recording → editable transcript → confirm-before-ask, rate-limit messaging,
 * and per-turn cloud read-aloud (spoken text byte-identical to the displayed
 * answer) with play/stop.
 */
const CASE = "gezag-niet-te-bepalen";
const JOINT = "gezamenlijk-ouderlijk-gezag";
const VOOGDIJ = "voogdij-derde";
const AI_ANSWER = "Uit de testdata blijkt dat er onvoldoende bewijs is voor automatische weigering.";
const STT_TEXT = "Hoe zit dat met bezwaar maken?";

interface Mocks {
  aiBodies: Array<{ slug?: string; lang?: string; question?: string; role?: string }>;
  speechBodies: Array<{ text?: string; lang?: string }>;
  transcribeCount: () => number;
}

async function mockProviders(
  page: Page,
  opts: {
    ai?: { status: number; body: unknown };
    transcribe?: { status: number; body: unknown };
    speech?: { status: number; body: string };
  } = {},
): Promise<Mocks> {
  const aiBodies: Mocks["aiBodies"] = [];
  const speechBodies: Mocks["speechBodies"] = [];
  let transcribeCount = 0;
  await page.route("**/api/companion/ai", (route) => {
    aiBodies.push(route.request().postDataJSON());
    void route.fulfill({ status: opts.ai?.status ?? 200, json: (opts.ai?.body ?? {
      mode: "ai",
      status: "answered",
      answer: AI_ANSWER,
      claimIds: [],
      sourceVersion: "demo",
    }) as object });
  });
  await page.route("**/api/companion/transcribe", (route) => {
    transcribeCount += 1;
    void route.fulfill({
      status: opts.transcribe?.status ?? 200,
      json: (opts.transcribe?.body ?? { status: "ok", text: STT_TEXT }) as object,
    });
  });
  await page.route("**/api/companion/speech", (route) => {
    speechBodies.push(route.request().postDataJSON());
    void route.fulfill({
      status: opts.speech?.status ?? 200,
      headers: { "content-type": "audio/mpeg" },
      body: opts.speech?.body ?? "ID3-mock-audio-bytes",
    });
  });
  return { aiBodies, speechBodies, transcribeCount: () => transcribeCount };
}

/** Deterministic browser-TTS fallback: never finishes until Stop is pressed. */
async function stubSpeechSynthesis(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        cancel() {},
        speak() {},
        getVoices: () => [],
        pause() {},
        resume() {},
      },
    });
  });
}

async function openAsk(page: Page): Promise<void> {
  await page.goto(`/nl/case/${CASE}?view=ask`);
  await expect(page.getByRole("heading", { name: "Vraag over dit voorbeeld" })).toBeVisible();
}

/** Re-enable AI after a panel remount; consent is remembered, the toggle is not. */
async function ensureAiOn(page: Page): Promise<void> {
  const toggle = page.getByRole("button", { name: "AI-antwoorden (experimenteel)" });
  if ((await toggle.getAttribute("aria-pressed")) === "true") return;
  await toggle.click();
  const gate = page.getByRole("dialog", { name: "Stem en AI naar de cloud" });
  if (await gate.isVisible().catch(() => false)) {
    await gate.getByRole("button", { name: "Ik begrijp dit en ga akkoord" }).click();
  }
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
}

async function enableAi(page: Page): Promise<void> {
  await page.getByRole("button", { name: "AI-antwoorden (experimenteel)" }).click();
  await page.getByRole("button", { name: "Ik begrijp dit en ga akkoord" }).click();
  await expect(page.getByRole("button", { name: "AI-antwoorden (experimenteel)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
}

test("consent gate: disclose before AI, cancel leaves it off, confirm switches it on", async ({ page }) => {
  await mockProviders(page);
  await openAsk(page);

  const toggle = page.getByRole("button", { name: "AI-antwoorden (experimenteel)" });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");

  // First switch-on attempt → disclosure sheet naming the provider.
  await toggle.click();
  const gate = page.getByRole("dialog", { name: "Stem en AI naar de cloud" });
  await expect(gate).toBeVisible();
  await expect(gate.getByText("Uw vraag en de voorbeelddata van deze casus", { exact: false })).toBeVisible();
  await expect(gate.getByText("Deze app logt of bewaart niets", { exact: false })).toBeVisible();
  await expect(gate.getByText("bepalen hun voorwaarden", { exact: false })).toBeVisible();

  // Cancel: nothing enabled, honest notice.
  await gate.getByRole("button", { name: "Niet gebruiken" }).click();
  await expect(gate).toHaveCount(0);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Niet gebruikt. U kunt blijven typen.")).toBeVisible();

  // Confirm: enabled, persistent provider disclosure visible.
  await toggle.click();
  await page.getByRole("dialog", { name: "Stem en AI naar de cloud" })
    .getByRole("button", { name: "Ik begrijp dit en ga akkoord" })
    .click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Uw vraag en de voorbeelddata van deze casus", { exact: false })).toBeVisible();
});

test("AI question through the mocked provider, request verified, curated on failure", async ({ page }) => {
  const mocks = await mockProviders(page);
  await openAsk(page);
  await enableAi(page);

  const question = "Mag de burger bezwaar maken tegen dit voorbeeld?";
  await page.locator("#companion-input").fill(question);
  await page.getByRole("button", { name: "Vragen", exact: true }).click();

  const turn = page.locator(".turn").first();
  await expect(turn.getByText(AI_ANSWER)).toBeVisible();
  await expect(turn.getByText("AI-gegenereerd — kan fout zijn")).toBeVisible();
  expect(mocks.aiBodies).toHaveLength(1);
  expect(mocks.aiBodies[0]).toMatchObject({ slug: CASE, lang: "nl", question });

  // Provider failure → graceful curated fallback with the honest failed note.
  await mockProviders(page, { ai: { status: 502, body: { status: "fallback", reason: "provider_error" } } });
  await page.locator("#companion-input").fill("Wat betekent dit voor de aanvrager?");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  const failed = page.locator(".turn").nth(1);
  await expect(failed.getByText("AI-antwoord niet beschikbaar. Hier is het gecontroleerde antwoord.")).toBeVisible();
  await expect(failed.getByText("Gecontroleerd antwoord")).toBeVisible();
});

test("cloud recording: gate, record, editable transcript, confirm before asking", async ({ page }) => {
  await mockProviders(page);
  await stubSpeechSynthesis(page);
  await openAsk(page);

  // First cloud recording attempt → audio disclosure names GreenPT on its EU
  // endpoint (the dummy GREENPT_API_KEY selects GreenPT STT) and that the app
  // does not store the recording.
  await page.getByRole("button", { name: "Opnemen (cloud)" }).click();
  const gate = page.getByRole("dialog", { name: "Stem en AI naar de cloud" });
  await expect(
    gate.getByText(
      "Uw opname wordt door GreenPT verwerkt op het EU-eindpunt voor spraak-tot-tekst. Deze app bewaart de opname niet.",
      { exact: true },
    ),
  ).toBeVisible();
  await gate.getByRole("button", { name: "Ik begrijp dit en ga akkoord" }).click();

  // Fake device records; the UI stops at 30 s — we stop much earlier.
  await expect(page.getByText("Neemt op… druk op Stoppen.")).toBeVisible();
  await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Stoppen", exact: true }).click();

  // Transcript arrives editable; nothing is auto-submitted.
  const transcript = page.locator("#companion-transcript");
  await expect(transcript).toHaveValue(STT_TEXT);
  await expect(page.locator(".turn")).toHaveCount(0);
  await expect(
    page.locator(".sheet.transcript").getByText("Er wordt niets automatisch verstuurd", { exact: false }),
  ).toBeVisible();

  // Resident edits, confirms into the input (still not sent), then asks.
  const edited = "Kan de burger bezwaar maken tegen dit voorbeeld?";
  await transcript.fill(edited);
  await page.getByRole("button", { name: "Gebruik deze tekst" }).click();
  await expect(page.locator("#companion-input")).toHaveValue(edited);
  await expect(page.locator(".turn")).toHaveCount(0);
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  await expect(page.locator(".turn").first().getByText(edited)).toBeVisible();
});

test("cloud recording rate limit is reported honestly, no transcript faked", async ({ page }) => {
  await mockProviders(page, { transcribe: { status: 429, body: { status: "rate_limited" } } });
  await openAsk(page);
  await page.getByRole("button", { name: "Opnemen (cloud)" }).click();
  await page.getByRole("dialog", { name: "Stem en AI naar de cloud" })
    .getByRole("button", { name: "Ik begrijp dit en ga akkoord" })
    .click();
  await expect(page.getByText("Neemt op… druk op Stoppen.")).toBeVisible();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Stoppen", exact: true }).click();
  await expect(page.getByText("Even later opnieuw proberen (limiet bereikt).")).toBeVisible();
  await expect(page.locator("#companion-transcript")).toHaveCount(0);
});

test("cloud read-aloud: gate, spoken text matches displayed answer, play/stop", async ({ page }) => {
  const mocks = await mockProviders(page);
  await stubSpeechSynthesis(page);
  await openAsk(page);
  await enableAi(page);

  await page.locator("#companion-input").fill("Mag de burger bezwaar maken?");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  const turn = page.locator(".turn").first();
  await expect(turn.getByText(AI_ANSWER)).toBeVisible();
  const play = turn.getByRole("button", { name: "Voorlezen", exact: true });

  // First use → TTS disclosure names OpenRouter/Fish Audio and the non-EU caveat.
  await play.click();
  const gate = page.getByRole("dialog", { name: "Stem en AI naar de cloud" });
  await expect(gate.getByText("OpenRouter (Fish Audio S3 Pro)", { exact: false })).toBeVisible();
  await expect(gate.getByText("niet gegarandeerd in de EU", { exact: false })).toBeVisible();
  await gate.getByRole("button", { name: "Ik begrijp dit en ga akkoord" }).click();

  // Playing: stop control visible; the spoken text is byte-identical to the
  // answer shown on screen (important qualifications included).
  const stop = turn.getByRole("button", { name: "Stoppen met voorlezen", exact: true });
  await expect(stop).toBeVisible();
  await expect.poll(() => mocks.speechBodies.length).toBeGreaterThan(0);
  const displayed = (await turn.locator("p.measure").first().innerText()).trim();
  expect(mocks.speechBodies[0].text).toBe(displayed);
  expect(mocks.speechBodies[0].text).toBe(AI_ANSWER);

  // Stop returns to the play control.
  await stop.click();
  await expect(play).toBeVisible();
});

test("delayed AI reply stays with its comparison pair across pair switches", async ({ page }) => {
  // Re-review P2: a REAL in-flight AI response on /compare — the provider
  // call is intercepted and held while the user switches one side of the
  // comparison pair client-side, then released. The reply must never appear
  // under the new pair, and must appear on the original pair when returned to.
  const aiBodies: Array<{ slug?: string; lang?: string; question?: string }> = [];
  let held: Route | null = null;
  let holdNext = true;
  await page.route("**/api/companion/ai", (route) => {
    aiBodies.push(route.request().postDataJSON());
    if (holdNext) {
      holdNext = false;
      held = route; // hold the response until the test releases it
    } else {
      // subsequent call = the failure/fallback path
      void route.fulfill({ status: 502, json: { status: "fallback", reason: "provider_error" } });
    }
  });

  await page.goto(`/nl/compare?a=${CASE}&b=${JOINT}`);
  await page.getByRole("button", { name: "Vraag het BesluitLens" }).click();
  // scope = side A, then enable AI through the disclosure gate
  await page.getByRole("button", { name: /^Deel A/ }).click();
  await enableAi(page);

  const question = "Wat is hier precies onzeker in dit voorbeeld?";
  await page.locator(".ask-dialog input.companion-input").fill(question);
  await page.getByRole("button", { name: "Vragen", exact: true }).click();

  // the request is in flight and held
  await expect.poll(() => aiBodies.length, { timeout: 10_000 }).toBe(1);
  expect(aiBodies[0]).toMatchObject({ slug: CASE, lang: "nl", question });

  // switch comparison side B while the AI response is still in flight
  // (client-side: the select pushes a new ?a=&b= without a page reload)
  await page.locator("#compare-b").selectOption(VOOGDIJ);
  await expect(page).toHaveURL(/b=voogdij-derde/);
  // the pair changed → the explicit scope chooser is back, nothing to show
  await expect(page.getByRole("button", { name: /^Deel A/ })).toBeVisible();

  // release the held response while the NEW pair is active
  const heldRoute = held as Route | null;
  held = null;
  expect(heldRoute).not.toBeNull();
  // condition-based wait instead of a fixed sleep: judge only after the
  // browser has actually received the released reply
  const released = page.waitForResponse(
    (r) => r.url().includes("/api/companion/ai") && r.status() === 200,
  );
  await heldRoute!.fulfill({
    status: 200,
    json: { mode: "ai", status: "answered", answer: AI_ANSWER, claimIds: [], sourceVersion: "demo" },
  });
  await released;
  await expect.poll(() => page.locator(".ask-dialog .turn").count()).toBe(0);

  // switch back to the original pair → the original reply is there
  // (this assertion retries until the released reply rendered, which proves
  // the response was processed before the checks below)
  await page.locator("#compare-b").selectOption(JOINT);
  await expect(page).toHaveURL(new RegExp(`b=${JOINT}`));
  await expect(page.locator(".ask-dialog .turn")).toHaveCount(1);
  const turn = page.locator(".ask-dialog .turn").first();
  await expect(turn.getByText(AI_ANSWER)).toBeVisible();
  await expect(turn.getByText("AI-gegenereerd — kan fout zijn")).toBeVisible();

  // revisiting the new pair AFTER the reply has been processed (it rendered
  // above) still shows zero turns — a settled-state check, no timing window
  await page.locator("#compare-b").selectOption(VOOGDIJ);
  await expect(page).toHaveURL(/b=voogdij-derde/);
  await expect(page.getByRole("button", { name: /^Deel A/ })).toBeVisible();
  await expect(page.locator(".ask-dialog .turn")).toHaveCount(0);
  await page.locator("#compare-b").selectOption(JOINT);
  await expect(page).toHaveURL(new RegExp(`b=${JOINT}`));
  await expect(page.locator(".ask-dialog .turn")).toHaveCount(1);

  // failure/fallback on the same pair: provider error → curated fallback.
  // The panel remounted when the pair came back, so the AI toggle is off
  // again — re-enable it (consent is remembered) before asking.
  await ensureAiOn(page);
  await page.locator(".ask-dialog input.companion-input").fill("Wat betekent dit voor de aanvrager?");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  const failed = page.locator(".ask-dialog .turn").nth(1);
  await expect(failed.getByText("AI-antwoord niet beschikbaar. Hier is het gecontroleerde antwoord.")).toBeVisible();
  await expect(failed.getByText("Gecontroleerd antwoord")).toBeVisible();

  // reversed scope: switch side A instead (another changed pair) → fresh
  // context with zero turns; switching back keeps both earlier turns
  await page.locator("#compare-a").selectOption(VOOGDIJ);
  await expect(page).toHaveURL(/a=voogdij-derde/);
  await expect(page.getByRole("button", { name: /^Deel A/ })).toBeVisible();
  await expect(page.locator(".ask-dialog .turn")).toHaveCount(0);
  await page.locator("#compare-a").selectOption(CASE);
  await expect(page.locator(".ask-dialog .turn")).toHaveCount(2);
});

test("scope: every companion surface asks in the resident scope (W12)", async ({ page }) => {
  // The boundary itself is enforced server-side and unit-tested (a resident
  // payload never carries reviewer material, and a resident answer citing a
  // tension id is rejected whole). What this browser test pins is the contract
  // at the client end: the surface declares its scope, and it is the narrow one.
  const mocks = await mockProviders(page);
  await openAsk(page);
  await enableAi(page);

  await page.getByLabel("Uw vraag").fill("Wat betekent de uitkomst voor mij?");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  await expect(page.locator(".turn").last()).toBeVisible();

  expect(mocks.aiBodies.length).toBeGreaterThan(0);
  for (const body of mocks.aiBodies) {
    expect(body.role).toBe("resident");
    expect(body.role).not.toBe("reviewer");
  }
  // the boundary statement is on screen in this mode too
  await expect(page.getByText(/De assistent ziet alleen wat op deze pagina staat/)).toBeVisible();
});
