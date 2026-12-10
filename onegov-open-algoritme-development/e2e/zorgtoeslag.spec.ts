import { expect, test } from "@playwright/test";

/**
 * Browser acceptance for the Zorgtoeslag second domain (build brief §8):
 * discoverability, the honest resident journey, domain-isolated companion,
 * domain-neutral comparison with an explicit cross-domain note, honest
 * unsupported pages, the owner register block (check not run), and the
 * machine-readable export with the correct notice.
 *
 * Nothing here executes an algorithm or computes an amount — the assertions
 * pin exactly that.
 */
const ZORG = "zorgtoeslag-voorschot-2026";

test("home lists the Zorgtoeslag example and the resident view shows the fictional notice", async ({ page }) => {
  await page.goto("/nl");
  const entry = page.locator("li", { hasText: "Zorgtoeslag: voorschot 2026" }).first();
  await expect(entry).toBeVisible();
  await entry.getByRole("link", { name: "Open als inwoner" }).click();
  await expect(page).toHaveURL(new RegExp(`/nl/case/${ZORG}`));

  // notice section: fictional stamp + mandatory disclaimer + stated income
  await expect(page.getByText("Fictieve voorbeeldbrief", { exact: true })).toBeVisible();
  await expect(page.getByText("verzonnen voor deze demo", { exact: false })).toBeVisible();
  await expect(page.getByText("geen aanspraak of bedrag berekend", { exact: false })).toBeVisible();
  await expect(page.getByText("€ 32.000", { exact: false }).first()).toBeVisible();

  // Gezag-specific surfaces are absent, Zorgtoeslag sections present
  await expect(page.getByRole("heading", { name: "Wat u nu moet weten" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Wat de brief stelt" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Geen bedrag berekend" })).toBeVisible();

  // language switch keeps the zorg view
  await page.locator('a[hreflang="en"]').first().click();
  await expect(page).toHaveURL(new RegExp(`/en/case/${ZORG}`));
  await expect(page.getByText("Fictional example notice", { exact: true })).toBeVisible();
});

test("zorg companion: curated zt- answers only, no Gezag cards, no network", async ({ page }) => {
  const aiCalls: string[] = [];
  await page.route("**/api/companion/ai", (route) => {
    aiCalls.push(route.request().url());
    void route.abort();
  });
  await page.goto(`/nl/case/${ZORG}?view=ask`);

  // suggestions come from the zorg deck
  const suggested = page.locator(".companion-suggested button");
  await expect(suggested).not.toHaveCount(0);
  await expect(page.getByRole("button", { name: "Hoe wordt mijn toeslag berekend?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Welke gegevens zijn hier gebruikt?" })).toHaveCount(0);

  // brief Q&A: calculation question → honest cannot-answer, grounded in sources
  await page.getByRole("button", { name: "Hoe wordt mijn toeslag berekend?" }).click();
  const turn = page.locator(".turn").first();
  await expect(turn).toBeVisible();
  await expect(turn.getByText("Kan ik niet vaststellen")).toBeVisible();
  await expect(turn.getByText("productie-algoritme niet uit", { exact: false })).toBeVisible();

  // long unknown question → honest fallback (still no invented answer)
  await page.locator("#companion-input").fill("wat gebeurt er met mijn gegevens bij de belastingdienst precies?");
  await page.getByRole("button", { name: "Vragen", exact: true }).click();
  const second = page.locator(".turn").nth(1);
  await expect(second.getByText("Geen passend antwoord", { exact: false })).toBeVisible();

  expect(aiCalls).toHaveLength(0);
});

test("zorg why and evidence tabs: register-vs-case separation and the trace boundary", async ({ page }) => {
  await page.goto(`/nl/case/${ZORG}?view=why`);
  await expect(page.getByRole("heading", { name: "Voorschot versus definitieve berekening" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Geen uitvoeringsspoor" })).toBeVisible();
  await expect(page.getByText("niet uitgevoerd, geen dossier benaderd", { exact: false })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Rechten en routes" })).toBeVisible();

  await page.goto(`/nl/case/${ZORG}?view=evidence`);
  // canvas leads with the notice statement, not a Gezag outcome
  const firstCard = page.locator(".canvas-btn").first();
  await expect(firstCard).toContainText("geschat jaarinkomen");
  await expect(page.getByRole("button", { name: /Hier is geen uitvoeringsspoor/ })).toBeVisible();
  // register justified/not lists are rendered for this domain
  await expect(page.locator("#panel-evidence").getByText("het doel van het algoritme")).toBeVisible();
  await expect(page.locator("#panel-evidence").getByText("dat de berekening hier echt is uitgevoerd")).toBeVisible();
  // export links point at this package
  await expect(page.locator('a[href="/api/evidence/' + ZORG + '"]')).not.toHaveCount(0);
});

test("compare: domain-neutral rows and an explicit cross-domain note", async ({ page }) => {
  await page.goto(`/nl/compare?a=${ZORG}&b=gezag-niet-te-bepalen`);
  await expect(page.getByText("Voorbeeld-domein", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Geregistreerd, niet uitgevoerd")).toBeVisible();
  await expect(page.getByText("Verwachte testgeval-uitkomst — niet uitgevoerd")).toBeVisible();
  await expect(page.getByText("uit verschillende domeinen", { exact: false })).toBeVisible();
  // no silent mislabel: the zorg column shows no perspective value
  await expect(page.getByText("Perspectief", { exact: true })).not.toHaveCount(0);
});

test("problem and timeline are honestly unavailable for this domain", async ({ page }) => {
  await page.goto(`/nl/case/${ZORG}/problem`);
  await expect(page.getByText("Niet beschikbaar in dit voorbeeld", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Voorbereiden van een vraag of bezwaar" })).toBeVisible();
  await expect(page.getByText("die wizard niet", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: /Terug naar het voorbeeld/ })).toBeVisible();
  // no wizard UI
  await expect(page.getByRole("tab")).toHaveCount(0);

  await page.goto(`/nl/case/${ZORG}/timeline`);
  await expect(page.getByText("Niet beschikbaar in dit voorbeeld", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tijdlijn van gegevensverwerking" })).toBeVisible();
  await expect(page.getByText("wordt daarom niet nagebootst", { exact: false })).toBeVisible();
});

test("owner: the fetched snapshot, eleven checks run on it; an unknown case is a 404", async ({ page }) => {
  await page.goto(`/nl/owner?case=${ZORG}`);
  await expect(page.getByRole("heading", { name: /Berekenen Zorgtoeslag/ })).toBeVisible();
  await expect(page.getByText("Momentopname 10 december 2026")).toBeVisible();
  // provenance is on screen: the record, the LARS number and the snapshot hash
  await expect(page.getByText(/sha256 [0-9a-f]{12}…/).first()).toBeVisible();
  await expect(page.locator("p.font-semibold", { hasText: "LARS 39548375" })).toBeVisible();
  await expect(page.getByRole("link", { name: /algoritmes\.overheid\.nl\/nl\/algoritme\/117418\/39548375/ })).toBeVisible();
  // the register's own data-source link is shown, not paraphrased
  await expect(page.getByRole("link", { name: /gegevensbijbesluiten\.overheid\.nl/ })).toHaveAttribute(
    "href",
    "https://gegevensbijbesluiten.overheid.nl/besluit/61720422",
  );

  // the eleven checks have actually run, with their own statuses
  await expect(page.getByRole("heading", { name: "Aanwezigheidscontroles — uitgevoerd op deze momentopname" })).toBeVisible();
  await expect(page.getByText("Veld aanwezig", { exact: true })).toHaveCount(5);
  await expect(page.getByText("Veld ontbreekt", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Aanwezig, maar zwak", { exact: true })).toHaveCount(4);
  await expect(page.getByText("Een mens moet lezen", { exact: true })).toHaveCount(1);
  await expect(page.getByText("niet uitgevoerd", { exact: true })).toHaveCount(0);

  // the API's "(null)" is named in words, and never printed raw
  await expect(
    page.locator("p.text-sm", { hasText: "Data Protection Impact Assessment (DPIA) (niet opgegeven)" }),
  ).toBeVisible();
  await expect(page.getByText("(null)", { exact: false })).toHaveCount(0);

  const res = await page.goto("/nl/owner?case=bestaat-niet-123");
  expect(res?.status()).toBe(404);
});

test("review workspace: notice-labelled facts and no outcomes section", async ({ page }) => {
  await page.goto(`/nl/review/${ZORG}`);
  await expect(page.getByRole("heading", { name: "Gegevens (vermeld in de voorbeeldbrief)" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alle uitkomsten in dit pakket" })).toHaveCount(0);
});

test("library search finds the domain entry", async ({ page }) => {
  await page.goto("/nl/library");
  await page.locator("#f-q").fill("zorgtoeslag");
  await expect(page.getByRole("link", { name: "Pakket openen" })).not.toHaveCount(0);
  await expect(page.getByText("Zorgtoeslag (voorschot)", { exact: true })).not.toHaveCount(0);
});

test("export API: zorg package, domain field, honest notice — never the Gezag RvIG notice", async ({ request }) => {
  const res = await request.get(`/api/evidence/${ZORG}`);
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  expect(json.domain).toBe("zorgtoeslag");
  expect(json.algorithmRole.mode).toBe("registered_not_executed");
  expect(json.algorithmRole.executed).toBe(false);
  expect(json.outcomes).toEqual([]);
  expect(json.notice).toMatch(/fictional/i);
  expect(json.notice).toMatch(/production algorithm was not executed/i);
  expect(json.notice).not.toMatch(/RvIG/);

  const idx = await (await request.get("/api/evidence")).json();
  const entry = idx.packages.find((p: { slug: string }) => p.slug === ZORG);
  expect(entry?.domain).toBe("zorgtoeslag");

  const nf = await request.get("/api/evidence/onbestaand-999");
  expect(nf.status()).toBe(404);
});

test("review questions: the three questions route to their own cards", async ({ page }) => {
  await page.goto(`/nl/case/${ZORG}?view=ask`);
  const suggested = page.locator(".companion-suggested button");
  await expect(suggested).not.toHaveCount(0);
  // the review's three questions are offered exactly
  await expect(page.getByRole("button", { name: "Waarom kan mijn toeslag later veranderen?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Wanneer komt de definitieve berekening?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hoe kan ik mijn inkomen corrigeren?" })).toBeVisible();

  // Q1 → why-change card, answered, without claiming a cause for this case
  await page.getByRole("button", { name: "Waarom kan mijn toeslag later veranderen?" }).click();
  const t1 = page.locator(".turn").first();
  await expect(t1).toContainText("gegevens die op dat moment bekend zijn");
  await expect(t1).toContainText("niet vastgesteld");

  // Q2 → final-calculation card (partial: honest about dates), not the
  // advance/definitive-decision card
  await page.getByRole("button", { name: "Wanneer komt de definitieve berekening?" }).click();
  const t2 = page.locator(".turn").nth(1);
  await expect(t2).toContainText("na 1 juli 2027");
  await expect(t2).toContainText("kan later zijn");
  await expect(t2).toContainText("garanderen zou misleidend zijn");

  // Q3 → income-correction card (partial: general guidance only)
  await page.getByRole("button", { name: "Hoe kan ik mijn inkomen corrigeren?" }).click();
  const t3 = page.locator(".turn").nth(2);
  await expect(t3).toContainText("Mijn toeslagen");
  await expect(t3).toContainText("niets te corrigeren voor u");
  await expect(t3).toContainText("geen advies over uw situatie");
  // current instruction page carries the answer; the March-2024 folder is
  // demoted from this grounding and stays package evidence only
  await expect(t3).toContainText("Ik wil een wijziging doorgeven");
  await expect(t3).not.toContainText("folder, maart 2024");
});

test("reviewed official source URLs are the ones rendered in the evidence", async ({ page }) => {
  await page.goto(`/nl/case/${ZORG}?view=evidence`);
  const panel = page.locator("#panel-evidence");
  await expect(panel.locator('a[href*="wat-is-een-definitieve-berekening"]')).not.toHaveCount(0);
  await expect(panel.locator('a[href="https://handboek.toeslagen.nl/htsn/24-bezwaar-bezwaar/"]')).not.toHaveCount(0);
  await expect(panel.locator('a[href*="informatieblad_zorgtoeslag_tg7211z61pl.pdf"]')).not.toHaveCount(0);
  await expect(panel.locator('a[href*="gegevensbijbesluiten.overheid.nl/besluit/61720422"]')).not.toHaveCount(0);
  // direct timing + income-change instructions (re-review P1/P2)
  await expect(panel.locator('a[href*="wanneer-krijg-ik-de-definitieve-berekening"]')).not.toHaveCount(0);
  await expect(panel.locator('a[href*="wijzigingen_doorgeven"]')).not.toHaveCount(0);
  // the March-2024 folder stays listed as package evidence (honestly dated);
  // it is demoted only from the answer grounding — asserted on the answer chip
  await expect(panel.locator('a[href*="Folder_DT_inkomensaanpassing_2024.pdf"]')).not.toHaveCount(0);
  // the dead pre-review destinations must not survive anywhere in the package
  const pkg = await (await page.request.get(`/api/evidence/${ZORG}`)).json();
  const json = JSON.stringify(pkg);
  expect(json).not.toContain("definitieve-berekening-toeslag");
  expect(json).not.toContain("catalogus.gegevensbijbesluiten.nl");
  expect(json).not.toContain("hoe_werken_toeslagen/bezwaar");
});

test("resident side frames an illustrative advance decision, not 'no decision'", async ({ page }) => {
  await page.goto(`/nl/case/${ZORG}?view=overview`);
  const overview = page.locator("#panel-overview");
  await expect(overview.getByText("voorschotbeschikking", { exact: false }).first()).toBeVisible();
  // the header disclaimer (outside the tab panels) carries the decision framing
  await expect(page.getByText("een voorschot is een besluit", { exact: false })).toBeVisible();

  await page.goto(`/nl/case/${ZORG}?view=why`);
  // hidden tab panels stay in the DOM — scope to the visible why panel
  const why = page.locator("#panel-why");
  await expect(why.getByText("na 1 juli 2027", { exact: false })).toBeVisible();
  await expect(why.getByText("kan later zijn", { exact: false })).toBeVisible();
  await expect(why.getByText("garandeert geen datum of uitkomst", { exact: false })).toBeVisible();

  // export notice keeps the same framing
  const res = await page.request.get(`/api/evidence/${ZORG}`);
  const json = await res.json();
  expect(json.notice).toMatch(/advance decision \(voorschotbeschikking\)/);
  // since W4 the checks run on a stored snapshot; the notice must say so
  expect(json.notice).toMatch(/eleven field-presence checks were run on a stored snapshot/);
  expect(json.notice).not.toMatch(/No register field check was run for this domain/);
  expect(json.decision.applies).toBe(true);
  expect(json.simulation.decisionStatus).toBe("fictional_example_no_real_decision");
});

test("owner: four states kept apart — check ran, human review did not; both drafts local and unsent", async ({ page }) => {
  await page.goto(`/nl/owner?case=${ZORG}`);

  // four states, visibly separated: the check ran, the human review did not
  await expect(page.getByRole("heading", { name: "Vier staten, gescheiden gehouden" })).toBeVisible();
  await expect(page.getByText("1. Mogelijkheid in de applicatie")).toBeVisible();
  await expect(page.getByText("2. Check uitgevoerd op dit record?")).toBeVisible();
  await expect(page.getByText(/^Ja — op de momentopname van 10 december 2026/)).toBeVisible();
  await expect(page.getByText("3. Veld gevonden of niet gevonden")).toBeVisible();
  await expect(page.getByText(/^Uitkomst: 5 velden aanwezig/)).toBeVisible();
  await expect(page.getByText("4. Inhoudelijk beoordeeld door een mens?")).toBeVisible();
  await expect(page.getByText(/^Nee\. Er is geen echte beoordelaar/)).toBeVisible();

  // draft that follows from the findings: right addressee, marked as a draft
  const ownerDraft = page.locator("#owner-draft");
  await expect(ownerDraft).toBeVisible();
  const ownerText = await ownerDraft.inputValue();
  expect(ownerText).toContain("Aan: algoritmeregister.toeslagen@toeslagen.nl");
  expect(ownerText).toContain("LARS 39548375");
  expect(ownerText).toContain("CONCEPT");
  expect(ownerText).toContain("Er is niets verstuurd");
  await expect(page.locator(".chip", { hasText: "NIET VERZONDEN — LOKAAL CONCEPT" })).toBeVisible();

  // the package-gap draft is kept, clearly separated from the register checks
  await expect(page.getByRole("heading", { name: "Terugkoppeling op wat dit pakket niet levert (lokaal concept)" })).toBeVisible();
  await expect(page.getByText(/gaat over wat dit demonstratiepakket niet levert — niet over wat de registratie mist/)).toBeVisible();
  await expect(page.locator(".chip", { hasText: "LOKAAL CONCEPT — NIET VERZONDEN" })).toBeVisible();
  const draft = page.locator("#gap-draft");
  const text = await draft.inputValue();
  expect(text).toContain("Niet geleverd in dit pakket");
  expect(text).not.toMatch(/de belastingdienst (ontbreekt|mist)|het register (ontbreekt|mist)/i);
  await expect(
    page.locator('section[aria-labelledby="zg-h"] p', { hasText: "Dit concept is geen registercontrole" }),
  ).toBeVisible();
});

test("zorg help page: domain-specific organisation note and official allowance route", async ({ page }) => {
  await page.goto(`/nl/case/${ZORG}/help`);
  await expect(page.getByText("Dit voorbeeld is fictief: er is geen echte organisatie die deze brief nam.", { exact: false })).toBeVisible();
  await expect(page.getByText("Dienst Toeslagen", { exact: false }).first()).toBeVisible();
  await expect(page.locator('a[href="https://www.toeslagen.nl/"]').first()).toBeVisible();
  // the mistyped Juridisch Loket domain must not appear anywhere
  await expect(page.locator('a[href="https://www.juridischeloket.nl/"]')).toHaveCount(0);
});
