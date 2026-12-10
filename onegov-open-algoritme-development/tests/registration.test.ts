import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AS_OF, HUMAN_ASSESSMENT, SNAPSHOT, draftMessage, runChecks, summarize } from "@/lib/registration";
import py from "@/data/generated/registration-check.python.json";

type PyRun = { as_of: string; findings: { id: string; status: string; message: string; question: string; fields: string[] }[]; summary: Record<string, string[]>; melding: string };

describe("registration check parity with the starter's real Python tool", () => {
  it("uses the same pinned date", () => {
    expect(AS_OF).toBe((py.plain as PyRun).as_of);
  });
  it.each([
    ["plain", [] as string[], py.plain as PyRun],
    ["R06 confirmed", ["R06"], py.confirmed_R06 as PyRun],
  ])("%s: ids, statuses and Dutch messages are identical", (_n, confirmed, ref) => {
    const ts = runChecks(SNAPSHOT.record, AS_OF, confirmed);
    expect(ts.map((f) => f.id)).toEqual(ref.findings.map((f) => f.id));
    expect(ts.map((f) => f.status)).toEqual(ref.findings.map((f) => f.status));
    expect(ts.map((f) => f.message.nl)).toEqual(ref.findings.map((f) => f.message));
    expect(ts.map((f) => f.question.nl)).toEqual(ref.findings.map((f) => f.question));
    expect(ts.map((f) => f.fields)).toEqual(ref.findings.map((f) => f.fields));
    expect(summarize(ts)).toEqual(ref.summary);
  });
  it.each([
    ["plain", [] as string[], py.plain as PyRun],
    ["R06 confirmed", ["R06"], py.confirmed_R06 as PyRun],
  ])("%s: the Dutch draft message equals the Python melding, except one deliberate line", (_n, confirmed, ref) => {
    // W2.4 removed a CLI hint from resident/owner-facing text ("bevestig met
    // --bevestig <id>"), which the starter's Python melding still contains.
    // Parity therefore holds for the whole message except that single line —
    // asserted explicitly below, so the divergence cannot grow unnoticed.
    const legacy = "(bevestig met --bevestig <id> als het echt ontbreekt)";
    const ours = "(nog door een mens te bevestigen)";
    const mine = draftMessage(runChecks(SNAPSHOT.record, AS_OF, confirmed), "nl");
    if (ref.melding.includes(legacy)) {
      // the unconfirmed-checks line: same position, human wording, no CLI flag
      expect(mine).toContain(ours);
      expect(mine).not.toContain(legacy);
      expect(mine).toBe(ref.melding.replace(legacy, ours));
    } else {
      // R06 confirmed: nothing is left for a human, so the line is absent —
      // and our message must match the Python one exactly.
      expect(ref.melding).not.toContain("--bevestig");
      expect(mine).toBe(ref.melding);
    }
    expect(mine).not.toContain("--bevestig");
  });
  it("gives the documented result for the gezag registration (R08 missing, R09/R10 attention, R06 manual)", () => {
    const s = summarize(runChecks());
    expect(s.ontbreekt).toEqual(["R08"]);
    expect(s.aandacht).toEqual(["R09", "R10"]);
    expect(s.handmatig).toEqual(["R06"]);
    expect(s.ok).toHaveLength(7);
  });
  it("R02 counts the data items: 31 lines for the gezag register (no list markup), unchanged", () => {
    const r02 = runChecks().find((f) => f.id === "R02");
    expect(r02?.status).toBe("ok");
    expect(r02?.message.nl).toBe("31 gegevens genoemd.");
    expect(r02?.message.en).toBe("31 data items named.");
  });
  it("what-if edits flip R08, and unconfirmed manual checks never reach the draft message", () => {
    const rec = { ...SNAPSHOT.record, objection_procedure: "<p>x</p>" };
    expect(summarize(runChecks(rec)).ontbreekt).toEqual([]);
    const msg = draftMessage(runChecks(), "en");
    expect(msg).toMatch(/Nothing has been sent/);
    expect(msg.split("---")[0]).not.toMatch(/R06/);
  });
  it("English messages exist for every finding and presence checks are separate from human assessment", () => {
    for (const f of runChecks()) expect(f.message.en.length).toBeGreaterThan(5);
    expect(HUMAN_ASSESSMENT.length).toBeGreaterThanOrEqual(3);
    expect(HUMAN_ASSESSMENT.find((h) => h.relatesTo === "R06")).toBeTruthy();
  });
});

describe("Gezag register snapshot", () => {
  it("stored record hash matches its recorded sha256 (same recipe as the Zorgtoeslag snapshot)", () => {
    const recordHash = createHash("sha256").update(JSON.stringify(SNAPSHOT.record), "utf8").digest("hex");
    expect(recordHash).toBe(SNAPSHOT.sha256);
  });
});
