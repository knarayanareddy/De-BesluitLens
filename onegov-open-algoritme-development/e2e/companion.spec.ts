import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/**
 * Browser acceptance for the resident build: action-oriented overview,
 * decision canvas, curated companion (with honest capability disclosures),
 * read-aloud, help/handoff sheet and the two-example comparison.
 */
const CASE = "gezag-niet-te-bepalen"; // indeterminate curated case
const JOINT = "gezamenlijk-ouderlijk-gezag"; // joint curated case

test("resident overview: four resident questions in default mode; annotations behind ?demo=1", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}`);
  const start = page.locator("#panel-overview .start-block");
  await expect(start.getByRole("heading", { name: "Wat u nu moet weten" })).toBeVisible();

  // the four cards answer the resident's questions, in order
  await expect(start.locator(".start-card")).toHaveCount(4);
  await expect(start.getByRole("heading", { name: "Wat is er uitgekomen?" })).toBeVisible();
  await expect(start.getByRole("heading", { name: "Waarom?" })).toBeVisible();
  await expect(start.getByRole("heading", { name: "Wat staat niet vast?" })).toBeVisible();
  await expect(start.getByRole("heading", { name: "Wat kunt u doen?" })).toBeVisible();
  // the "what can you do" card lists concrete numbered steps, ending with the no-send line
  const steps = start.getByTestId("next-steps").locator("li");
  await expect(steps).toHaveCount(5);
  await expect(steps.nth(0)).toContainText("Controleer uw gegevens");
  await expect(steps.nth(0).getByRole("link", { name: "Officiële bron" })).toHaveAttribute(
    "href",
    /rijksoverheid\.nl\/documenten\/vraag-en-antwoord\/privacy-en-persoonsgegevens/,
  );
  await expect(steps.nth(3).getByRole("link", { name: "Officiële bron" })).toHaveAttribute(
    "href",
    /rijksoverheid\.nl\/documenten\/vraag-en-antwoord\/bezwaar-en-beroep/,
  );
  await expect(start.getByText("Er wordt niets automatisch verstuurd.")).toBeVisible();

  // the generated "why" sentence names rule, data and outcome (not curated prose)
  const whyCard = start.locator(".start-card").nth(1);
  await expect(whyCard).toContainText("Volgens de openbare regel");
  await expect(whyCard).toContainText("Welk gegeven precies de doorslag gaf, weten we niet");

  // default mode: no demo meta-labels in the reading path …
  await expect(page.getByTestId("demo-annotations")).toHaveCount(0);
  await expect(page.locator(".stamp")).toHaveCount(0);
  await expect(start.locator(".start-facts")).toHaveCount(0);
  // … but the honest boundary stays
  await expect(start.getByText("Dit is een testvoorbeeld, geen echt besluit", { exact: false })).toBeVisible();
  // and the shell disclosure is untouched (the tape at the top of every route)
  await expect(page.locator(".tape").first()).toBeVisible();
  await expect(page.locator(".tape").first()).toContainText("Fictief voorbeeld");

  // annotated mode restores chips, scenario id, stamp and fact counts
  await page.goto(`/nl/case/${CASE}?demo=1`);
  await expect(page.getByTestId("demo-annotations")).toBeVisible();
  await expect(page.getByTestId("demo-annotations")).toContainText("Fictief voorbeeld");
  await expect(page.locator(".stamp")).toHaveCount(1);
  await expect(page.locator("#panel-overview .start-facts")).toBeVisible();
  await expect(page.locator("#panel-overview .start-facts")).toContainText("gegevens vermeld in het testgeval");

  // annotated mode survives tab switches (URL keeps view and demo)
  await page.goto(`/nl/case/${CASE}?demo=1`);
  const startAnnotated = page.locator("#panel-overview .start-block");
  await startAnnotated.getByRole("button", { name: "Vraag over dit voorbeeld" }).click();
  await expect(page).toHaveURL(/view=ask/);
  await expect(page).toHaveURL(/demo=1/);
  await expect(page.locator("#panel-ask")).toBeVisible();
  await expect(page.locator("#tab-ask")).toHaveAttribute("aria-selected", "true");

  // language switch preserves the view; the demo flag is not silently dropped
  await page.locator('a[hreflang="en"]').first().click();
  await expect(page).toHaveURL(new RegExp(`/en/case/${CASE}\\?`));
  await expect(page).toHaveURL(/view=ask/);
  await expect(page.getByRole("heading", { name: "Ask about this example" })).toBeVisible();
});

test("companion: curated answer with evidence, fallback, privacy interrupt — no network", async ({ page }) => {
  const aiCalls: string[] = [];
  await page.route("**/api/companion/ai", (route) => {
    aiCalls.push(route.request().url());
    void route.abort();
  });
  // deterministic "unsupported browser" path for speech input
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: undefined });
    Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: undefined });
  });

  await page.goto(`/nl/case/${CASE}?view=ask`);
  await expect(page.getByRole("heading", { name: "Vraag over dit voorbeeld" })).toBeVisible();
  await expect(page.locator(".companion-suggested button")).not.toHaveCount(0);

  // capability disclosures: AI is off, speech is unavailable — nothing faked
  await expect(page.getByText("AI is niet geconfigureerd in deze demo", { exact: false })).toBeVisible();
  await expect(page.getByText("Spraaknotatie is niet beschikbaar in deze browser", { exact: false })).toBeVisible();

  // suggested question → curated answer grounded in the package
  await page.locator(".companion-suggested button", { hasText: "Welke gegevens zijn hier gebruikt?" }).click();
  const turn = page.locator(".turn").first();
  await expect(turn).toBeVisible();
  await expect(turn.getByText("Gecontroleerd antwoord")).toBeVisible();
  await expect(turn.getByText("Gedeeltelijk", { exact: true })).toBeVisible();
  await expect(turn.getByText("Gebaseerd op")).toBeVisible();
  await expect(turn.getByText("fictief testgeval", { exact: false })).toBeVisible();
  await expect(turn.getByRole("link", { name: "Open bewijs en bronnen" })).toBeVisible();

  // unmatched short question → clarification card, never an invented answer
  await page.locator("#companion-input").fill("gezellig");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  const second = page.locator(".turn").nth(1);
  await expect(second.getByText("Meer specifieke vraag nodig")).toBeVisible();
  await expect(second.getByText("Dat weet ik niet zeker", { exact: false })).toBeVisible();

  // identifier-looking input → privacy interrupt
  await page.locator("#companion-input").fill("mijn bsn is 123456789");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  const third = page.locator(".turn").nth(2);
  await expect(third.getByText("Privacyherinnering")).toBeVisible();
  await expect(third.getByText("burgerservicenummer", { exact: false })).toBeVisible();

  // default mode must not have called the AI route at all
  expect(aiCalls).toHaveLength(0);
  await expect(page.getByText("AI-antwoord niet beschikbaar")).toHaveCount(0);
});

test("companion: case isolation of the 'nobody has authority' misconception", async ({ page }) => {
  // indeterminate case: the question is suggested and answered with the correction
  await page.goto(`/nl/case/${CASE}?view=ask`);
  await expect(
    page.locator(".companion-suggested button", { hasText: "Betekent dit dat niemand gezag heeft?" }),
  ).toBeVisible();
  await page.locator(".companion-suggested button", { hasText: "Betekent dit dat niemand gezag heeft?" }).click();
  const turn = page.locator(".turn").first();
  await expect(turn.getByText("Nee.", { exact: false })).toBeVisible();
  await expect(turn.getByText("betekent niet dat niemand gezag heeft", { exact: false })).toBeVisible();

  // joint case: the question is neither suggested nor answered as if it applied
  await page.goto(`/nl/case/${JOINT}?view=ask`);
  await expect(
    page.locator(".companion-suggested button", { hasText: "Betekent dit dat niemand gezag heeft?" }),
  ).toHaveCount(0);
  await page.locator("#companion-input").fill("betekent dit dat niemand gezag heeft");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  const turn2 = page.locator(".turn").first();
  await expect(turn2.getByText("Geen passend antwoord")).toBeVisible();
});

test("decision canvas: statement → evidence panel, keyboard operable, not an execution trace", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}?view=evidence`);
  const canvas = page.locator("#panel-evidence .canvas");
  await expect(canvas.getByRole("heading", { name: "Van brief naar bewijs" })).toBeVisible();
  await expect(canvas.getByText("Dit is een bewijskaart — geen uitvoeringsspoor", { exact: false })).toBeVisible();
  await expect(canvas.getByText("niet dat het algoritme is uitgevoerd", { exact: false })).toBeVisible();

  const buttons = canvas.locator(".canvas-btn");
  await expect(buttons.first()).toBeVisible();
  const total = await buttons.count();
  expect(total).toBeGreaterThanOrEqual(1);
  expect(total).toBeLessThanOrEqual(5);

  // first statement opens by default with its evidence record
  await expect(buttons.first()).toHaveAttribute("aria-expanded", "true");
  const firstPanel = canvas.locator(".canvas-panel").first();
  await expect(firstPanel.getByText("Aard van het bewijs")).toBeVisible();
  await expect(firstPanel.getByText("Waar het op rust")).toBeVisible();

  // switching statements works by keyboard
  const second = buttons.nth(1);
  await second.focus();
  await page.keyboard.press("Enter");
  await expect(second).toHaveAttribute("aria-expanded", "true");
  await expect(buttons.first()).toHaveAttribute("aria-expanded", "false");
  await expect(canvas.locator(".canvas-panel")).toHaveCount(1);

  // "ask about this" hands the statement to the companion
  await canvas.getByRole("button", { name: "Vraag hierover" }).click();
  await expect(page).toHaveURL(/view=ask/);
  const seeded = page.locator(".turn").first();
  await expect(seeded.locator(".turn-q")).not.toBeEmpty();
  await expect(seeded.getByText("Gecontroleerd antwoord")).toBeVisible();
});

test("read-aloud: honest unavailable state when no voices exist", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [],
        addEventListener() {},
        removeEventListener() {},
        speak() {},
        cancel() {},
        pause() {},
        resume() {},
      },
    });
  });
  await page.goto(`/nl/case/${CASE}`);
  const group = page.locator("#panel-overview .read-aloud");
  await expect(group).toBeVisible();
  await expect(group.getByText("Voorlezen is niet beschikbaar in deze browser", { exact: false })).toBeVisible();
  await expect(group.getByRole("button", { name: "Voorlezen" })).toHaveCount(0);
  // the on-screen text stays readable regardless
  await expect(group.getByText("Voorlezen gebruikt de spraakfunctie van uw browser", { exact: false })).toBeVisible();
});

test("read-aloud: play, pause and stop against a stubbed speech engine", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [{ lang: "nl-NL", name: "Stub", voiceURI: "stub", default: true, localService: true }],
        addEventListener() {},
        removeEventListener() {},
        speak() {
          /* never fires onend: the reading state stays observable */
        },
        cancel() {},
        pause() {},
        resume() {},
      },
    });
    class StubUtterance {
      text: string;
      lang = "";
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      configurable: true,
      value: StubUtterance,
    });
  });
  await page.goto(`/nl/case/${CASE}`);
  const group = page.locator("#panel-overview .read-aloud");
  await group.getByRole("button", { name: "Voorlezen", exact: true }).click();
  await expect(group.getByText("Aan het voorlezen…")).toBeVisible();
  await group.getByRole("button", { name: "Pauze" }).click();
  await expect(group.getByText("Gepauzeerd.")).toBeVisible();
  await group.getByRole("button", { name: "Hervatten" }).click();
  await expect(group.getByText("Aan het voorlezen…")).toBeVisible();
  await group.getByRole("button", { name: "Stoppen" }).click();
  await expect(group.getByText("Aan het voorlezen…")).toHaveCount(0);
  await expect(group.getByText("Gepauzeerd.")).toHaveCount(0);
});

test("help page: three distinct paths, official links, selective handoff, nothing sent", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}/help`);
  await expect(page.getByRole("heading", { level: 1, name: "Hulp van een mens — drie verschillende wegen" })).toBeVisible();
  await expect(page.getByText("Hulp bij digitaal gebruik")).toBeVisible();
  await expect(page.getByText("Een vraag over een echt besluit")).toBeVisible();
  await expect(page.getByText("Bezwaar maken of juridische hulp")).toBeVisible();

  // official links, verified domains
  const ido = page.locator('a[href="https://www.informatiepuntdigitaleoverheid.nl/"]');
  await expect(ido.first()).toBeVisible();
  // P2 (independent review): official Juridisch Loket domain (the previous
  // spelling was a typo). Toeslagen.nl is allowance-specific (domain "zorgtoeslag"),
  // so it must not show on this gezag case.
  await expect(page.locator('a[href="https://www.juridischloket.nl/"]').first()).toBeVisible();
  await expect(page.locator('a[href="https://www.toeslagen.nl/"]')).toHaveCount(0);

  // no send affordance anywhere on the page
  await expect(page.getByRole("button", { name: /verstuur|send/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /verstuur|send/i })).toHaveCount(0);

  // handoff preview: DEMO stamp, only selected sections
  const sheet = page.locator(".handoff-sheet");
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("DEMO — NIETS VERSTUURD");
  await expect(sheet).toContainText("Korte samenvatting van het voorbeeld");
  await expect(sheet).not.toContainText("Bewijsregels en bronnen");

  await page.getByLabel("Bewijsregels en bronnen die erbij horen").check();
  await expect(sheet).toContainText("Bewijsregels en bronnen");
  await page.getByLabel("Mijn voorbereide vraag of zorg").check();
  await expect(sheet).toContainText("Er is nog geen voorbereide vraag in deze browser");

  // local download carries the stamp
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Downloaden als tekst" }).click();
  const file = await dl;
  const content = readFileSync(await file.path(), "utf8");
  expect(content).toContain("DEMO — NIETS VERSTUURD");
  expect(content).not.toMatch(/(^|\D)\d{9}(\D|$)/);
});

test("compare page: two separate examples, explicitly not a run of the algorithm", async ({ page }) => {
  await page.goto("/nl/compare");
  await expect(page.getByRole("heading", { level: 1, name: "Twee testgevallen naast elkaar" })).toBeVisible();
  await expect(
    page.getByText("Dit zijn twee aparte voorbeelden. We hebben geen gegevens gewijzigd en het RvIG-algoritme niet uitgevoerd.", { exact: false }),
  ).toBeVisible();
  await expect(page.locator(".compare-col")).toHaveCount(2);

  await page.locator("#compare-b").selectOption("gezag-niet-te-bepalen");
  await expect(page).toHaveURL(/b=gezag-niet-te-bepalen/);
  await expect(page.locator(".compare-col")).toHaveCount(2);
  await expect(page.getByText("geen berekening van wat er met úw situatie zou gebeuren", { exact: false })).toBeVisible();

  // picking the same example twice is called out instead of pretending a diff
  await page.locator("#compare-b").selectOption("gezamenlijk-ouderlijk-gezag");
  await expect(
    page.locator('.compare-page [role="status"]', { hasText: "Kies twee verschillende voorbeelden." }),
  ).toBeVisible();

  // English boundary copy
  await page.goto("/en/compare");
  await expect(
    page.getByText("We did not change data and did not run the RvIG algorithm.", { exact: false }),
  ).toBeVisible();
});
