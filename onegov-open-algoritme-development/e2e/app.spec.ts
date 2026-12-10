import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/**
 * Browser-level acceptance for the review's E2E list: role switching, query
 * persistence across the language switch, wizard lifecycle, exports, case
 * switching, multi-outcome rendering, timeline states, translation fallback,
 * responsive layout and the health endpoint — plus live checks of the P1-8
 * language tags and the P2-11 erase-all control.
 */
const CASE = "gezag-niet-te-bepalen"; // curated case
const LIB_CASE = "bevoegdheid-tot-gezag-11"; // first (non-curated) fixture case

test("health: the API reports ok with or without a database", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.ok).toBe(true);
  expect(body.service).toBe("besluitlens");
  expect(typeof body.database.configured).toBe("boolean");
});

test("legal framing: four Awb questions act as navigation, no compliance claim", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}?view=overview`);
  const block = page.getByTestId("awb-block");
  await expect(block).toBeVisible();
  await expect(block).toContainText("3:46");
  await expect(block).toContainText("3:47");
  await expect(block).toContainText("niet gedaan");
  await expect(block).not.toContainText(/voldoet aan/i);

  // question 2 → the Why tab, step 1
  await block.locator('[data-awb="data"]').click();
  await expect(page).toHaveURL(/view=why/);
  await expect(page.locator("#why-step-1")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Gegevens uit het testgeval/ })).toBeVisible();

  // question 3 → the same tab, step 2 (the public rule)
  await page.goto(`/nl/case/${CASE}?view=overview`);
  await page.getByTestId("awb-block").locator('[data-awb="rule"]').click();
  await expect(page).toHaveURL(/view=why/);
  await expect(page.locator("#why-step-2")).toBeVisible();

  // question 1 → back to the outcome heading; question 4 → the options heading
  await page.goto(`/nl/case/${CASE}?view=overview`);
  await page.getByTestId("awb-block").locator('[data-awb="outcome"]').click();
  await expect(page.locator("#outcome-h")).toBeVisible();
  await page.getByTestId("awb-block").locator('[data-awb="action"]').click();
  await expect(page.locator("#next-h")).toBeVisible();
});

test("print disclosure is in the page but invisible on screen", async ({ page }) => {
  // W0b: the artefact (print/PDF) carries the disclosure; the screen does not.
  await page.goto(`/nl/case/${CASE}?view=overview`);
  const block = page.locator(".print-disclosure");
  await expect(block).toHaveCount(1);
  await expect(block).toBeHidden();
  await expect(block).toContainText("Demonstratie met fictieve gegevens");
  await page.emulateMedia({ media: "print" });
  await expect(block).toBeVisible();
  await expect(block).toContainText("geen echt besluit");
  await page.emulateMedia({ media: "screen" });
  await expect(block).toBeHidden();
});

test("print shows the overview, why and evidence panels whichever tab is active", async ({ page }) => {
  // The printed copy carries the whole resident case, not only the active tab.
  for (const view of ["overview", "why", "evidence"]) {
    await page.goto(`/nl/case/${CASE}?view=${view}`);
    await page.emulateMedia({ media: "print" });
    for (const id of ["panel-overview", "panel-why", "panel-evidence"]) {
      const display = await page.locator(`#${id}`).evaluate((el) => getComputedStyle(el).display);
      expect(display, `${id} from ${view}`).not.toBe("none");
    }
    await expect(page.locator("#panel-overview")).toBeVisible();
    await expect(page.locator("#panel-why")).toBeVisible();
    await expect(page.locator("#panel-evidence")).toBeVisible();
    // the companion (ask) panel is screen-only and stays out of the printed copy
    await expect(page.locator("#panel-ask")).toBeHidden();
    // the screen-only controls (print button, tab bar) stay off the page
    await expect(page.getByRole("button", { name: "Afdrukken" })).toBeHidden();
    await page.emulateMedia({ media: "screen" });
  }
});

test("home: resident entry first, organisations section below; the language switch keeps the query", async ({ page }) => {
  await page.goto("/nl?demo=1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Heeft u een brief gekregen over een besluit?");
  const primary = page.getByRole("link", { name: "Bekijk het voorbeeld als inwoner" });
  await expect(primary).toHaveAttribute("href", /\/nl\/case\/gezag-niet-te-bepalen/);
  await expect(page.getByRole("link", { name: "Bekijk het Zorgtoeslag-voorbeeld" })).toHaveAttribute(
    "href",
    /\/nl\/case\/zorgtoeslag-voorschot-2026/,
  );
  // the organisations section comes after the resident entry
  const orgHeading = page.getByRole("heading", { level: 2, name: "Voor organisaties en beoordelaars" });
  await expect(orgHeading).toBeVisible();
  expect(
    await page.evaluate(() => {
      const org = document.getElementById("org-h");
      const primary = document.querySelector('a[href*="/nl/case/gezag-niet-te-bepalen"]');
      return Boolean(org && primary && primary.compareDocumentPosition(org) & Node.DOCUMENT_POSITION_FOLLOWING);
    }),
  ).toBe(true);
  const enLink = page.locator('a[hreflang="en"]').first();
  await expect(enLink).toBeVisible();
  await enLink.click();
  await expect(page).toHaveURL(/\/en\?demo=1$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Did you receive a letter about a decision?");
  await expect(page.getByRole("heading", { level: 2, name: "For organisations and reviewers" })).toBeVisible();
});

test("home: no two links share an accessible name with different destinations (WCAG 2.4.4)", async ({ page }) => {
  await page.goto("/nl");
  const links = await page.locator("a[href]").evaluateAll((els) =>
    els.map((el) => ({
      name: (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim(),
      href: (el as HTMLAnchorElement).getAttribute("href") ?? "",
    })),
  );
  const destinations = new Map<string, Set<string>>();
  for (const { name, href } of links) {
    if (!destinations.has(name)) destinations.set(name, new Set());
    destinations.get(name)!.add(href);
  }
  const clashes = [...destinations].filter(([, hrefs]) => hrefs.size > 1).map(([name, hrefs]) => `${name} → ${[...hrefs].join(", ")}`);
  expect(clashes).toEqual([]);
});

test("home: role tabs and case picker are hidden; case pages keep them", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nl");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("#case-picker")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Werkruimte" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Hoofdnavigatie" })).toBeVisible();

  await page.goto(`/nl/case/${CASE}`);
  await expect(page.locator("#case-picker")).toHaveCount(1);
  // at 390px the role bar sits in a closed disclosure; it opens on demand
  await expect(page.getByRole("navigation", { name: "Werkruimte" })).toBeHidden();
  await page.getByText("Weergave en voorbeeld kiezen").click();
  await expect(page.getByRole("navigation", { name: "Werkruimte" })).toBeVisible();
});

test("mobile 390px case page: the letter starts above the fold; role bar is a closed disclosure", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/nl/case/${CASE}`);
  const disclosure = page.locator("details.role-disclosure");
  await expect(disclosure).toHaveCount(1);
  await expect(disclosure.locator("> summary")).toBeVisible();
  await expect(disclosure).toHaveJSProperty("open", false);
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toBeVisible();
  const box = await h1.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeLessThan(844);
});

test("desktop 1280px case page: role tabs and case picker are visible without a disclosure", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/nl/case/${CASE}`);
  await expect(page.getByRole("navigation", { name: "Werkruimte" })).toBeVisible();
  await expect(page.locator("#case-picker")).toBeVisible();
  await expect(page.locator("details.role-disclosure > summary")).toBeHidden();
});

test("role switching: resident → reviewer → algorithm owner", async ({ page }) => {
  await page.goto(`/en/case/${CASE}`);
  const reviewer = page.getByRole("link", { name: "Reviewer", exact: true });
  await expect(reviewer).toBeVisible();
  await reviewer.click();
  await expect(page).toHaveURL(new RegExp(`/en/review/${CASE}`));

  await page.getByRole("link", { name: "Algorithm owner", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/en/owner\\?case=${CASE}`));

  await page.getByRole("link", { name: "Resident", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/en/case/${CASE}`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("case switching via the case picker changes the active case", async ({ page }) => {
  await page.goto(`/en/case/${CASE}`);
  // wait for hydration: pre-hydration HTML briefly contains the Suspense fallback bar too
  await expect(page.locator("#case-picker")).toHaveCount(1);
  await page.locator("#case-picker").selectOption("meerdere-uitkomsten");
  await expect(page).toHaveURL(/\/en\/case\/meerdere-uitkomsten/);
  await expect(page.locator("#case-picker")).toHaveValue("meerdere-uitkomsten");
});

test("wizard lifecycle: steps, local draft save and restore", async ({ page }) => {
  await page.goto(`/en/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(page).toHaveURL(/step=2/);

  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(page).toHaveURL(/step=3/);

  await page.locator("#own-words").fill("E2E draft line.");
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(page).toHaveURL(/step=4/);

  await page.getByRole("button", { name: "Keep draft locally" }).click();
  await expect(page.getByText("Kept in this browser.")).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/step=4/);
  await expect(page.locator("#draft")).not.toHaveValue("");
  const stored = await page.evaluate(
    (slug) => localStorage.getItem(`besluitlens:problem:${slug}`),
    CASE,
  );
  expect(stored).toBeTruthy();
  const parsed = JSON.parse(stored!) as { facts: string[]; text: string };
  expect(parsed.facts.length).toBeGreaterThan(0);
  expect(parsed.text).toBe("E2E draft line.");
});

test("multi-outcome case announces its outcome count", async ({ page }) => {
  await page.goto("/en/case/meerdere-uitkomsten");
  await expect(page.getByText(/This test case has \d+ outcomes/).first()).toBeVisible();
});

test("timeline: simulated events are visibly marked", async ({ page }) => {
  await page.goto(`/en/case/${CASE}/timeline`);
  await expect(page.locator('[data-kind="synthetic_event"]').first()).toBeVisible();
});

test("evidence export downloads the package JSON", async ({ page }) => {
  await page.goto(`/en/case/${CASE}?view=evidence`);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: /Download JSON/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename().length).toBeGreaterThan(0);
});

test("untranslated source is labelled and tagged in the EN interface (P1-8)", async ({ page }) => {
  await page.goto(`/en/case/${LIB_CASE}?view=why`);
  await expect(page.getByText("Original Dutch source text — not yet translated").first()).toBeVisible();
  // :visible — the Overview's start cards (hidden on ?view=why) now also carry lang="nl" spans (QA F-3)
  await expect(page.locator('span[lang="nl"]:visible').first()).toBeVisible();
});

test("mobile viewport: the home page has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/en");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("mobile viewport 390px: key routes have no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of [
    "/nl",
    `/nl/case/${CASE}`,
    "/nl/platform",
    "/nl/compare",
    "/nl/library",
  ]) {
    await page.goto(route);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, route).toBeLessThanOrEqual(1);
  }
});

test("about page: local-data disclosure and the erase-all control (P2-11)", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("besluitlens:problem:seeded", JSON.stringify({ draft: "x" }));
    window.localStorage.setItem("other-app:key", "keep");
  });
  await page.goto("/en/about");
  await expect(page.getByRole("heading", { name: "Data that stays on this device" })).toBeVisible();
  await expect(page.getByText(/Do not enter real personal data/)).toBeVisible();

  // Optional cloud processing is disclosed on the About page: local-by-
  // default claim is scoped, no-logging is scoped to the app, and provider /
  // platform retention is pointed at their own terms (no EU claim for Fish).
  await expect(page.getByRole("heading", { name: "Optional cloud features (off by default)" })).toBeVisible();
  await expect(page.getByText(/By default this website sends nothing to a server/)).toBeVisible();
  await expect(page.getByText(/This application does not log or store prompts, transcripts or audio/)).toBeVisible();
  await expect(page.getByText(/governed by their own terms/)).toBeVisible();
  await expect(page.getByText(/not guaranteed to be processed in the EU/)).toBeVisible();

  await page.getByRole("button", { name: "Erase local data" }).click();
  await expect(page.getByRole("status")).toHaveText("Everything erased.");

  const remaining = await page.evaluate(() => ({
    app: localStorage.getItem("besluitlens:problem:seeded"),
    other: localStorage.getItem("other-app:key"),
  }));
  expect(remaining.app).toBeNull();
  expect(remaining.other).toBe("keep"); // foreign keys are never touched
});

test("unsaved wizard state survives a language switch (regression)", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=2/);
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=3/);
  await page.locator("#own-words").fill("Onopgeslagen tekst die bewaard moet blijven.");
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=4/);
  await page.locator("#draft").fill("Aangepast concept voor de taalwissel.");

  // switch language WITHOUT pressing "keep locally" — nothing may be lost
  await page.locator('a[hreflang="en"]').first().click();
  await expect(page).toHaveURL(new RegExp(`/en/case/${CASE}/problem\\?step=4`));
  await expect(page.locator("#draft")).toHaveValue("Aangepast concept voor de taalwissel.");

  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page).toHaveURL(/step=3/);
  await expect(page.locator("#own-words")).toHaveValue("Onopgeslagen tekst die bewaard moet blijven.");

  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page).toHaveURL(/step=2/);
  await expect(page.locator('input[type="checkbox"]').first()).toBeChecked();

  await page.getByRole("button", { name: "Previous" }).click();
  // step 1 carries no ?step= parameter (goStep deletes it)
  await expect(page).toHaveURL(new RegExp(`/en/case/${CASE}/problem$`));
  await expect(page.locator('input[name="path"]').first()).toBeChecked();
});

test("denied local storage is reported explicitly, not silently", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: { getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked, key: blocked, length: 0 },
    });
  });
  await page.goto(`/en/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/step=4/);
  await page.getByRole("button", { name: "Keep draft locally" }).click();
  await expect(page.getByText("Could not save — local storage is blocked or full.")).toBeVisible();
});

test("wizard autosave reports the truth: saved when it saves, silent when it cannot", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=2/);
  await page.locator('input[type="checkbox"]').first().check();
  // with content in the draft and working storage, the status line says so
  await expect(page.getByText("Automatisch bewaard in deze browser.")).toBeVisible();
  // and it survives a language switch with the query intact (see regression test above)
  await page.locator('a[hreflang="en"]').first().click();
  await expect(page).toHaveURL(new RegExp(`/en/case/${CASE}/problem\\?step=2`));
  await expect(page.getByText("Automatically saved in this browser.")).toBeVisible();
});

test("blocked storage → the wizard's Terug link offers stay / recover / leave; text retained when cancelled", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: { getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked, key: blocked, length: 0 },
    });
  });
  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.locator("#own-words").fill("Tekst die niet bewaard kan worden.");
  await expect(page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" })).toBeVisible();

  // Terug (a Next.js client-side link) is intercepted with a choice dialog
  await page.getByRole("link", { name: "Terug" }).click();
  const guard = page.getByRole("dialog", { name: "Uw tekst is nog niet bewaard" });
  await expect(guard).toBeVisible();
  await expect(page).toHaveURL(/step=3/); // navigation did NOT happen yet

  // recover: the dialog's download carries the draft
  const dl = page.waitForEvent("download");
  await guard.getByRole("button", { name: "Tekst downloaden" }).click();
  const file = await dl;
  expect(readFileSync(await file.path(), "utf8")).toContain("Tekst die niet bewaard kan worden.");
  await expect(guard.getByText("Gedownload. Kies nu of u wilt blijven of verlaten.")).toBeVisible();

  // stay: dialog closes, URL unchanged, text retained
  await guard.getByRole("button", { name: "Blijven en verder werken" }).click();
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(/step=3/);
  await expect(page.locator("#own-words")).toHaveValue("Tekst die niet bewaard kan worden.");

  // leave: the original link runs and navigation completes without a second prompt
  await page.getByRole("link", { name: "Terug" }).click();
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "Toch verlaten" }).click();
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/nl/case/${CASE}$`));
});

test("quota-failing storage → leaving through the main navigation is guarded and the draft is retained", async ({ page }) => {
  await page.addInitScript(() => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => (data.has(k) ? (data.get(k) as string) : null),
      setItem: (k: string, v: string) => {
        if (String(v).length > 200) throw new DOMException("quota exceeded", "QuotaExceededError");
        data.set(k, String(v));
      },
      removeItem: (k: string) => void data.delete(k),
      clear: () => data.clear(),
      key: (i: number) => [...data.keys()][i] ?? null,
      get length() {
        return data.size;
      },
    };
    Object.defineProperty(window, "localStorage", { configurable: true, value: store });
  });
  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.locator('input[type="checkbox"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.locator("#own-words").fill("X".repeat(300)); // real write fails (quota)
  await expect(page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" })).toBeVisible();

  // a header navigation link (client-side) must not silently drop the draft
  await page.getByRole("link", { name: "Testgevallen", exact: true }).click();
  const guard = page.getByRole("dialog", { name: "Uw tekst is nog niet bewaard" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "Blijven en verder werken" }).click();
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(/problem/);
  await expect(page.locator("#own-words")).toHaveValue("X".repeat(300));
});

test("working storage → ordinary navigation is never interrupted by the guard", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.locator("#own-words").fill("Bewaarde tekst.");
  // saving works → the truthful status is shown…
  await expect(page.getByText("Automatisch bewaard in deze browser.")).toBeVisible();
  // …and leaving through the same Terug link needs no dialog at all
  await page.getByRole("link", { name: "Terug" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/nl/case/${CASE}$`));
});

/** Blocked storage + a draft at step 3, with the case page as the previous history entry. */
async function setupBlockedWizardAtStep3(page: import("@playwright/test").Page) {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: { getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked, key: blocked, length: 0 },
    });
  });
  await page.goto(`/nl/case/${CASE}`);
  // Enter the wizard through the in-app link (client-side navigation): browser
  // Back then traverses within the SAME document, where popstate fires and the
  // guard can act. A full page load would make Back a document swap instead.
  await page.getByRole("link", { name: "Er klopt iets niet", exact: true }).click();
  await expect(page).toHaveURL(/\/problem$/);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=3/);
  await page.locator("#own-words").fill("Tekst die niet bewaard kan worden.");
  await expect(
    page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" }),
  ).toBeVisible();
}

test("blocked storage → browser Back is undone by the guard; staying keeps the text", async ({ page }) => {
  await setupBlockedWizardAtStep3(page);
  // popstate cannot be cancelled: the guard stashes the draft, steps back to
  // this entry and shows the same stay / recover / leave dialog
  void page.goBack().catch(() => undefined);
  const guard = page.getByRole("dialog", { name: "Uw tekst is nog niet bewaard" });
  await expect(guard).toBeVisible();
  await expect(page).toHaveURL(/problem\?step=3/); // the Back step was undone
  await expect(page.locator("#own-words")).toHaveValue("Tekst die niet bewaard kan worden.");
  await guard.getByRole("button", { name: "Blijven en verder werken" }).click();
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(/problem\?step=3/);
  await expect(page.locator("#own-words")).toHaveValue("Tekst die niet bewaard kan worden.");
});

test("blocked storage → browser Back + leave; Forward restores the in-memory draft", async ({ page }) => {
  await setupBlockedWizardAtStep3(page);
  void page.goBack().catch(() => undefined);
  const guard = page.getByRole("dialog", { name: "Uw tekst is nog niet bewaard" });
  await expect(guard).toBeVisible();
  await expect(page).toHaveURL(/problem\?step=3/);
  await guard.getByRole("button", { name: "Toch verlaten" }).click();
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/nl/case/${CASE}$`)); // the Back step completed
  // Forward back into the wizard: the in-memory copy survives the route
  // change (storage is blocked) and is restored — no dialog on return
  void page.goForward().catch(() => undefined);
  await expect(page).toHaveURL(/problem\?step=3/);
  await expect(page.locator("#own-words")).toHaveValue("Tekst die niet bewaard kan worden.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" }),
  ).toBeVisible(); // still blocked, still protected
});

test("working storage → browser Back and Forward behave natively with the text intact", async ({ page }) => {
  await page.goto(`/nl/case/${CASE}`);
  await page.getByRole("link", { name: "Er klopt iets niet", exact: true }).click(); // same-document entry
  await expect(page).toHaveURL(/\/problem$/);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=3/);
  await page.locator("#own-words").fill("Tekst die in de browser bewaard wordt.");
  await expect(page.getByText("Automatisch bewaard in deze browser.")).toBeVisible();
  await page.goBack(); // ordinary history: nothing is intercepted
  await expect(page).toHaveURL(new RegExp(`/nl/case/${CASE}$`));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/problem\?step=3/);
  await expect(page.locator("#own-words")).toHaveValue("Tekst die in de browser bewaard wordt.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("full-page entry → browser Back leaves the document behind the native leave-confirmation", async ({ page }) => {
  // Separate documents (two full loads): popstate in the wizard never fires,
  // so the app dialog cannot run — the browser's own beforeunload prompt is
  // the protection here, the same one that covers reload and tab close.
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: { getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked, key: blocked, length: 0 },
    });
  });
  await page.goto(`/nl/case/${CASE}`);
  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.locator("#own-words").fill("Tekst die niet bewaard kan worden.");
  await expect(
    page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" }),
  ).toBeVisible();
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.type());
    void d.accept(); // the resident confirms the native prompt
  });
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/nl/case/${CASE}$`));
  expect(dialogs).toContain("beforeunload"); // the browser asked before leaving
});

test("nav guard dialog is keyboard-modal: Tab cycles inside it, never to the page behind", async ({ page }) => {
  await setupBlockedWizardAtStep3(page);
  await page.locator('a[hreflang="en"]').first().click();
  const guard = page.getByRole("dialog", { name: "Uw tekst is nog niet bewaard" });
  await expect(guard).toBeVisible();
  // declared aria-modal → focus must wrap at the dialog's boundaries
  await guard.getByRole("button", { name: "Toch verlaten" }).focus();
  await page.keyboard.press("Tab");
  await expect(guard.getByRole("button", { name: "Blijven en verder werken" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(guard.getByRole("button", { name: "Toch verlaten" })).toBeFocused();
  // a full Tab cycle never lands on anything behind the dialog
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    const inside = await page.evaluate(() => {
      const dlg = document.querySelector('[role="dialog"][aria-modal="true"]');
      return !!dlg && dlg.contains(document.activeElement);
    });
    expect(inside).toBe(true);
  }
  await page.keyboard.press("Escape"); // Escape still cancels
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(/step=3/);
  await expect(page.locator("#own-words")).toHaveValue("Tekst die niet bewaard kan worden.");
});

test("status and protection follow the real draft write: small writes pass, the large draft is rejected", async ({ page }) => {
  // Quota-shaped storage: tiny values (any probe) succeed, payloads over
  // 200 chars fail — exactly the case where a storage probe would lie.
  await page.addInitScript(() => {
    const data = new Map<string, string>();
    const store = {
      getItem: (k: string) => (data.has(k) ? (data.get(k) as string) : null),
      setItem: (k: string, v: string) => {
        if (String(v).length > 200) {
          throw new DOMException("quota exceeded", "QuotaExceededError");
        }
        data.set(k, String(v));
      },
      removeItem: (k: string) => void data.delete(k),
      clear: () => data.clear(),
      key: (i: number) => [...data.keys()][i] ?? null,
      get length() {
        return data.size;
      },
    };
    Object.defineProperty(window, "localStorage", { configurable: true, value: store });
  });

  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=2/);
  await page.locator('input[type="checkbox"]').first().check();

  // the real draft payload still fits → truthful "saved", no warning
  await expect(page.getByText("Automatisch bewaard in deze browser.")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" })).toHaveCount(0);

  // grow the draft past the limit → the real write now fails although every
  // small write still succeeds; the user must be warned instead of told "saved"
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=3/);
  await page.locator("#own-words").fill("X".repeat(300));
  const warning = page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" });
  await expect(warning).toBeVisible();
  await expect(page.getByText("Automatisch bewaard in deze browser.")).toHaveCount(0);

  // and the text is recoverable from inside the warning
  const rescue = page.waitForEvent("download");
  await warning.getByRole("button", { name: "Download als tekst" }).click();
  const file = await rescue;
  expect(readFileSync(await file.path(), "utf8")).toContain("X".repeat(300));
});

test("owner: query-only case switching updates ?case= and the shown case", async ({ page }) => {
  await page.goto("/en/owner?case=gezag-niet-te-bepalen");
  await expect(page.locator("#case-picker")).toHaveCount(1);
  await page.locator("#case-picker").selectOption("voogdij-derde");
  await expect(page).toHaveURL(/\?case=voogdij-derde/);
  await expect(page.locator("#case-picker")).toHaveValue("voogdij-derde");
  // semantic check: the owner surface now names the newly selected case
  // (picker labels are short; the case-link paragraph uses the full headline)
  await expect(
    page.locator("p").filter({ hasText: "Passport for Bert: gezag does not lie with the parents" }).first(),
  ).toBeVisible();
});

test("evidence export downloads parseable package JSON with real content", async ({ page }) => {
  await page.goto(`/en/case/${CASE}?view=evidence`);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: /Download JSON/ }).click();
  const download = await downloadPromise;
  const file = await download.path();
  expect(file).toBeTruthy();
  const pkg = JSON.parse(readFileSync(file!, "utf8")) as {
    schema: string;
    slug: string;
    claims: unknown[];
    sources: unknown[];
  };
  expect(pkg.schema).toBe("besluitlens.evidence-package");
  expect(pkg.slug).toBe(CASE);
  expect(pkg.claims.length).toBeGreaterThan(0);
  expect(pkg.sources.length).toBeGreaterThan(0);
});

test("source links point at the real external sources", async ({ page }) => {
  await page.goto(`/en/case/${CASE}?view=evidence`);
  const law = page.locator('a[href="https://wetten.overheid.nl/BWBR0005212"]').first();
  await expect(law).toBeVisible();
  await expect(law).toHaveAttribute("rel", "noreferrer");
  await expect(page.locator('a[href*="algoritmes.overheid.nl/nl/algoritme/"]').first()).toBeVisible();
  await expect(
    page.locator('a[href="https://rechtspraak.nl/zelf-regelen/uittreksel-gezagsregister"]').first(),
  ).toBeVisible();

  // the rule citation on the "why" view links the upstream feature file at its line
  await page.goto(`/en/case/${CASE}?view=why`);
  const ruleLink = page.locator('a[href*="/blob/"][href*="#L"]').first();
  await expect(ruleLink).toBeVisible();
  await expect(ruleLink).toHaveAttribute("href", /https:\/\/.+\/blob\/.+#L\d+$/);
});

test("blocked storage → enter text → switch language warns before navigation", async ({ page }) => {
  await page.addInitScript(() => {
    const blocked = () => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      value: { getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked, key: blocked, length: 0 },
    });
  });
  await page.goto(`/nl/case/${CASE}/problem`);
  await page.locator('input[name="path"]').first().check();
  await page.getByRole("button", { name: "Volgende" }).click();
  await page.getByRole("button", { name: "Volgende" }).click();
  await expect(page).toHaveURL(/step=3/);
  await page.locator("#own-words").fill("Tekst die niet bewaard kan worden.");

  // the failure is surfaced while typing — before any navigation happens
  // (scoped: Next.js also renders an empty role=alert route announcer)
  const warning = page.getByRole("alert").filter({ hasText: "Lokale opslag is geblokkeerd of vol" });
  await expect(warning).toBeVisible();

  // autosave must NOT claim success while storage is blocked (truthfulness)
  await expect(page.getByText("Automatisch bewaard in deze browser.")).toHaveCount(0);

  // recovery path: the text can still be rescued from inside the warning
  await expect(warning.getByRole("button", { name: "Kopiëren" })).toBeVisible();
  const rescue = page.waitForEvent("download");
  await warning.getByRole("button", { name: "Download als tekst" }).click();
  const rescueFile = await rescue;
  expect(readFileSync(await rescueFile.path(), "utf8")).toContain(
    "Tekst die niet bewaard kan worden.",
  );

  // client-side navigation (the language switch) is guarded with an explicit
  // stay / recover / leave choice — beforeunload never fires for soft nav
  await page.locator('a[hreflang="en"]').first().click();
  const guard = page.getByRole("dialog", { name: "Uw tekst is nog niet bewaard" });
  await expect(guard).toBeVisible();
  await guard.getByRole("button", { name: "Blijven en verder werken" }).click();
  await expect(guard).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/nl/case/${CASE}/problem`)); // cancelled → stayed
  await expect(page.locator("#own-words")).toHaveValue("Tekst die niet bewaard kan worden."); // retained

  // full-page unloads still get the native confirmation (reload / close tab).
  // A dismissed beforeunload cancels the navigation, which leaves page.reload()
  // hanging forever — fire it detached and assert on the resulting state.
  const dialogs: string[] = [];
  page.on("dialog", (d) => {
    dialogs.push(d.type());
    void d.dismiss(); // dismiss = cancel the unload
  });
  void page.reload().catch(() => undefined);
  await expect.poll(() => dialogs, { timeout: 5_000 }).toContain("beforeunload");
  await expect(page).toHaveURL(new RegExp(`/nl/case/${CASE}/problem`)); // stayed
  await expect(page.locator("#own-words")).toHaveValue("Tekst die niet bewaard kan worden.");
});
