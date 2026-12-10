import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPackage } from "@/lib/evidence/build";
import { buildAiRequest, scopedPackage, validateAiAnswer } from "@/lib/companion/ai";

/**
 * W12: the context boundary between the resident and reviewer scopes.
 *
 * This is NOT access control and the tests do not pretend it is: there is no
 * authentication in this app. What is asserted is the narrower promise — a
 * resident-scoped request is never assembled with reviewer-only units, and a
 * resident-scoped answer that cites one is rejected whole.
 *
 * Reviewer-only material is derived from fields that already exist: claims of
 * type "tension" and the `tensions` list (what the reviewer view shows as
 * "contradictory or unclear"). No package field was added — the compat promise
 * stays at two additive fields.
 */

// A case that actually carries a tension (RNI residence vs the facts).
const TENSE = "gezag-niet-te-bepalen";
const CLEAN = "gezamenlijk-ouderlijk-gezag";

describe("scope derivation", () => {
  it("resident scope is a strict subset of reviewer scope", () => {
    const pkg = buildPackage(TENSE)!;
    const resident = scopedPackage(pkg, "resident");
    const reviewer = scopedPackage(pkg, "reviewer");
    expect(reviewer).toBe(pkg); // reviewer keeps everything, unchanged
    expect(resident.claims.length).toBeLessThan(reviewer.claims.length);
    expect(resident.tensions).toEqual([]);
    expect(reviewer.tensions.length).toBeGreaterThan(0);
    const reviewerIds = new Set(reviewer.claims.map((c) => c.id));
    for (const c of resident.claims) expect(reviewerIds.has(c.id)).toBe(true);
    // nothing else about the package changes
    expect(resident.facts).toBe(pkg.facts);
    expect(resident.sources).toBe(pkg.sources);
    expect(resident.reasonSentence).toEqual(pkg.reasonSentence);
  });

  it("drops exactly the tension claims, and only those", () => {
    for (const slug of [TENSE, CLEAN]) {
      const pkg = buildPackage(slug)!;
      const resident = scopedPackage(pkg, "resident");
      const dropped = pkg.claims.filter((c) => !resident.claims.some((r) => r.id === c.id));
      expect(dropped.every((c) => c.type === "tension")).toBe(true);
      expect(resident.claims.every((c) => c.type !== "tension")).toBe(true);
    }
  });

  it("a case without tensions has the same claims in both scopes", () => {
    const pkg = buildPackage(CLEAN)!;
    expect(scopedPackage(pkg, "resident").claims).toEqual(pkg.claims);
  });
});

describe("request assembly", () => {
  it("the resident payload never contains reviewer-only text or ids", () => {
    const pkg = buildPackage(TENSE)!;
    const tension = pkg.claims.find((c) => c.type === "tension")!;
    const resident = buildAiRequest(pkg, "Wat heeft de beoordelaar gemarkeerd?", "nl", "resident");
    expect(resident.role).toBe("resident");
    // the wall is in the input: the tension's id and text are not in the payload
    expect(resident.user).not.toContain(tension.id);
    expect(resident.user).not.toContain(tension.text.nl);
    expect(resident.allowedClaimIds).not.toContain(tension.id);
    // nor are the tension objects
    expect(resident.user).not.toContain(pkg.tensions[0].title.nl);
    // and the system prompt says the notes are out of scope
    expect(resident.system).toMatch(/reviewer's notes|beoordelaar/i);
  });

  it("the reviewer payload contains them (same code, wider scope)", () => {
    const pkg = buildPackage(TENSE)!;
    const tension = pkg.claims.find((c) => c.type === "tension")!;
    const reviewer = buildAiRequest(pkg, "Wat heeft de beoordelaar gemarkeerd?", "nl", "reviewer");
    expect(reviewer.role).toBe("reviewer");
    expect(reviewer.user).toContain(tension.id);
    expect(reviewer.user).toContain(tension.text.nl);
    expect(reviewer.allowedClaimIds).toContain(tension.id);
  });

  it("defaults to the narrowest scope", () => {
    const pkg = buildPackage(TENSE)!;
    expect(buildAiRequest(pkg, "vraag", "nl").role).toBe("resident");
  });
});

describe("response validation", () => {
  it("rejects a resident answer that cites a reviewer-only id, as a whole", () => {
    const pkg = buildPackage(TENSE)!;
    const tension = pkg.claims.find((c) => c.type === "tension")!;
    const raw = { answer: "De beoordelaar markeerde iets.", claimIds: [tension.id] };
    expect(validateAiAnswer(raw, pkg, "resident")).toEqual({ ok: false, reason: "invalid_ids" });
    // the same answer is fine in the reviewer scope
    expect(validateAiAnswer(raw, pkg, "reviewer")).toEqual({
      ok: true,
      answer: "De beoordelaar markeerde iets.",
      claimIds: [tension.id],
    });
    // and the default is the narrow one
    expect(validateAiAnswer(raw, pkg)).toEqual({ ok: false, reason: "invalid_ids" });
  });

  it("still accepts a resident answer that cites resident material", () => {
    const pkg = buildPackage(TENSE)!;
    const residentClaim = pkg.claims.find((c) => c.type !== "tension")!;
    const out = validateAiAnswer({ answer: "Antwoord.", claimIds: [residentClaim.id] }, pkg, "resident");
    expect(out.ok).toBe(true);
  });
});

describe("the route enforces the same wall", () => {
  const env = process.env;
  let bodies: string[] = [];

  beforeEach(() => {
    bodies = [];
    process.env = {
      ...env,
      BESLUITLENS_AI_ENDPOINT: "https://provider.invalid/chat",
      BESLUITLENS_AI_KEY: "test-key",
      BESLUITLENS_AI_MODEL: "test-model",
    };
    delete process.env.GREENPT_API_KEY;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        bodies.push(String(init?.body ?? ""));
        const pkg = buildPackage(TENSE)!;
        return new Response(
          JSON.stringify({
            answer: "De beoordelaar markeerde een spanning.",
            claimIds: ["claim-t-rni-residence"],
            packageId: pkg.packageId,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    process.env = env;
  });

  const call = async (role?: string) => {
    const { POST } = await import("@/app/api/companion/ai/route");
    const body = { slug: TENSE, lang: "nl", question: "Wat heeft de beoordelaar gemarkeerd?", ...(role ? { role } : {}), view: role ?? "resident" };
    return POST(
      new Request("http://localhost/api/companion/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );
  };

  it("sends no reviewer material upstream for a resident question, and rejects the answer", async () => {
    const res = await call();
    expect(res.status).toBe(502);
    expect((await res.json()).status).toBe("fallback");
    expect(bodies).toHaveLength(1);
    // the outbound payload — the wall is here, not in the response
    expect(bodies[0]).not.toContain("claim-t-rni-residence");
    expect(bodies[0]).not.toMatch(/tegenstrijdig|contradiction|demo_flagged|reviewStatus/);
  });

  it("lets a reviewer-scoped request through, with the tension in the payload", async () => {
    const res = await call("reviewer");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.claimIds).toEqual(["claim-t-rni-residence"]);
    expect(bodies[0]).toContain("claim-t-rni-residence");
  });

  it("treats an unknown role as resident", async () => {
    const res = await call("admin");
    expect(res.status).toBe(502);
    expect(bodies[0]).not.toContain("claim-t-rni-residence");
  });
});
