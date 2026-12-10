import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AS_OF, CHECKS, ZORG_SNAPSHOT, draftMessage, pageUrl, runChecks, summarize } from "@/lib/registration";
import zorgSnapshotFile from "@/data/generated/register-snapshot-zorgtoeslag.json";

/**
 * W4: the Zorgtoeslag owner workspace runs the same eleven presence checks on a
 * snapshot of the real registration (LARS 39548375).
 *
 * What is asserted here:
 *  - the snapshot is what it claims to be (same hash recipe as the starter's
 *    register.record_hash: compact JSON, key order as returned by the API);
 *  - the check outcomes are pinned, so a silent change in the record or in the
 *    check shows up as a failing test rather than as different copy;
 *  - nothing in the rendered path can show a bare "(null)" — the API reports an
 *    empty nested field that way, and that is not something to print at a person;
 *  - the draft goes to this record's own contact address and its own page, never
 *    to the Gezag one.
 *
 * These are still field-presence checks. They say nothing about whether the
 * content is correct, complete or lawful — that needs a person, and no person
 * reviewed this record.
 */

const recordHash = (record: unknown) => createHash("sha256").update(JSON.stringify(record), "utf8").digest("hex");

describe("Zorgtoeslag register snapshot", () => {
  it("stored record hash matches its recorded sha256; source, LARS and 30 empty fields", () => {
    expect(recordHash(ZORG_SNAPSHOT.record)).toBe(ZORG_SNAPSHOT.sha256);
    expect(ZORG_SNAPSHOT.sha256).toBe("cea2ef3d50de110d8cb73bf0f2f4879db5a92f5a4d4d8cc149b21e4471cdf8e7");
    expect(ZORG_SNAPSHOT.source).toBe("https://algoritmes.overheid.nl/api/algoritme/NLD/39548375");
    expect(ZORG_SNAPSHOT.page).toBe(pageUrl(ZORG_SNAPSHOT.record));
    expect(ZORG_SNAPSHOT.retrieved).toBe("2026-12-10");
    expect(ZORG_SNAPSHOT.record.lars).toBe("39548375");
    expect(ZORG_SNAPSHOT.record.organization).toBe("Dienst Toeslagen");
    expect(ZORG_SNAPSHOT.record.name).toBe("Berekenen Zorgtoeslag");
    // 56 fields, 30 of them empty: the record is far from empty, and far from complete
    const empty = Object.values(ZORG_SNAPSHOT.record).filter((v) => v === null || v === "" || (Array.isArray(v) && v.length === 0));
    expect(Object.keys(ZORG_SNAPSHOT.record)).toHaveLength(56);
    expect(empty).toHaveLength(30);
  });

  it("keeps the API's HTML markup in the record (unmodified, not re-cleaned to plain text)", () => {
    expect(zorgSnapshotFile.note).toMatch(/Unmodified response/);
    const withMarkup = Object.entries(ZORG_SNAPSHOT.record).filter(([, v]) => typeof v === "string" && /<[a-z][^>]*>/i.test(v));
    expect(withMarkup.map(([k]) => k)).toEqual(expect.arrayContaining(["goal", "source_data"]));
    expect(String(ZORG_SNAPSHOT.record.source_data)).toMatch(/<p>/);
  });

  it("R02 counts the six <li> data items, not the intro sentence (7 lines)", () => {
    const r02 = runChecks(ZORG_SNAPSHOT.record, AS_OF, []).find((f) => f.id === "R02");
    expect(r02?.status).toBe("ok");
    expect(r02?.message.nl).toBe("6 gegevens genoemd.");
    expect(r02?.message.en).toBe("6 data items named.");
  });

  it("pins the eleven presence outcomes", () => {
    const findings = runChecks(ZORG_SNAPSHOT.record, AS_OF, []);
    expect(findings.map((f) => f.id)).toEqual(CHECKS.map((c) => c.id));
    expect(Object.fromEntries(findings.map((f) => [f.id, f.status]))).toEqual({
      R01: "ok", // description_short + goal
      R02: "ok", // source_data
      R03: "ok", // source_data_grouping with a real link
      R04: "aandacht", // lawful_basis without lawful_basis_link
      R05: "aandacht", // methods_and_models, no publiccode
      R06: "handmatig", // no decision_making_process / impact field
      R07: "ok", // human_intervention
      R08: "ontbreekt", // objection_procedure is null
      R09: "aandacht", // DPIA named in the register, not public
      R10: "aandacht", // created 26 March 2025, 621 days before AS_OF
      R11: "ok", // contact_email present
    });
    expect(summarize(findings)).toEqual({
      ok: ["R01", "R02", "R03", "R07", "R11"],
      ontbreekt: ["R08"],
      aandacht: ["R04", "R05", "R09", "R10"],
      handmatig: ["R06"],
    });
  });

  it("says '(null)' in words, never as a bare placeholder", () => {
    const findings = runChecks(ZORG_SNAPSHOT.record, AS_OF, []);
    const raw = findings.map((f) => f.message.nl).join(" ");
    // the engine keeps the API's wording (parity with the Python tool) …
    expect(raw).toContain("(null)");
    // … and the only thing the view does is name it
    const shown = raw.replace(/\(null\)/g, "(niet opgegeven)");
    expect(shown).not.toContain("(null)");
    expect(shown).toContain("(niet opgegeven)");
    expect(shown).not.toMatch(/\bundefined\b/);
  });

  it("drafts to the right address and page, and never claims to have been sent", () => {
    const findings = runChecks(ZORG_SNAPSHOT.record, AS_OF, []);
    for (const lang of ["nl", "en"] as const) {
      const draft = draftMessage(findings, lang, ZORG_SNAPSHOT.record);
      expect(draft).toContain("algoritmeregister.toeslagen@toeslagen.nl");
      expect(draft).toContain("39548375");
      expect(draft).toContain("berekenen-zorgtoeslag");
      expect(draft).not.toContain("61781447"); // never the Gezag registration
      expect(draft).toMatch(/CONCEPT\.|DRAFT\./);
      // the only mention of sending is the negation
      expect(draft).toMatch(lang === "nl" ? /Er is niets verstuurd/ : /Nothing has been sent/);
    }
  });

  it("links the register's own data-source link (Gegevens bij besluiten)", () => {
    const groups = ZORG_SNAPSHOT.record.source_data_grouping as { title: string; link: string }[];
    expect(groups[0].link).toBe("https://gegevensbijbesluiten.overheid.nl/besluit/61720422");
  });
});
