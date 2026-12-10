import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/companion/ai/route";
import {
  buildReviewerChecklist,
  buildReviewerAiRequest,
  checklistRefs,
  isReviewerImprovementQuestion,
} from "@/lib/companion/reviewer-mode";
import { routeQuestion } from "@/lib/companion/route";
import { buildPackage, curatedSlugs } from "@/lib/evidence/build";
import { getDict } from "@/lib/i18n";

const MEES = "gezag-niet-te-bepalen";
const pkg = buildPackage(MEES)!;
const tensionClaim = pkg.claims.find((c) => c.type === "tension")!;
const ENDPOINT = "https://provider.example/v1/answers";
const QUESTION_NL = "Wat kan ik nog meer doen om de uitleg beter of completer te maken?";
const QUESTION_EN = "What more can I do to make this explanation better or more rounded?";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function post(body: unknown): Promise<Response> {
  return POST(
    new Request("http://localhost/api/companion/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const reviewerBody = { slug: MEES, lang: "nl", question: QUESTION_NL, role: "reviewer", view: "reviewer" };

describe("intent", () => {
  it("recognises what-more / improve / what-is-missing questions in NL and EN", () => {
    expect(isReviewerImprovementQuestion(QUESTION_NL)).toBe(true);
    expect(isReviewerImprovementQuestion(QUESTION_EN)).toBe(true);
    expect(isReviewerImprovementQuestion("How can this explanation be improved?")).toBe(true);
    expect(isReviewerImprovementQuestion("Wat ontbreekt er nog?")).toBe(true);
  });

  it("each reviewer suggested question (EN and NL) routes to the checklist without a key", () => {
    for (const lang of ["en", "nl"] as const) {
      for (const question of getDict(lang).companion.reviewerSuggested) {
        expect(isReviewerImprovementQuestion(question), question).toBe(true);
        // the panel only takes the checklist path when the curated router would not hand the question off
        expect(["answer", "no_match"], question).toContain(routeQuestion(pkg, question, lang).route);
      }
    }
  });

  it("does not treat ordinary questions as improvement questions", () => {
    expect(isReviewerImprovementQuestion("welke regel is hier gebruikt?")).toBe(false);
    expect(isReviewerImprovementQuestion("which rule?")).toBe(false);
  });
});

describe("deterministic checklist (no AI key)", () => {
  it("every item cites only ids that exist in the package, for every curated case", () => {
    for (const slug of curatedSlugs()) {
      const p = buildPackage(slug)!;
      const refs = checklistRefs(p);
      for (const lang of ["nl", "en"] as const) {
        const items = buildReviewerChecklist(p, lang);
        for (const item of items) {
          expect(item.cites.length, `${slug}/${item.id} must cite something`).toBeGreaterThan(0);
          for (const ref of item.cites) expect(refs.has(ref), `${slug}/${item.id} cites unknown ${ref}`).toBe(true);
        }
      }
    }
  });

  it("(Mees) lists the unverified facts by count and id, citing those fact ids", () => {
    const items = buildReviewerChecklist(pkg, "en");
    const facts = items.find((i) => i.id === "facts-unverified")!;
    const unverified = pkg.facts.filter((f) => !f.verified).map((f) => f.id);
    expect(unverified).toHaveLength(11);
    expect(facts.text.startsWith("11 facts are not verified")).toBe(true);
    expect(facts.cites).toEqual(unverified);
  });

  it("(Mees) names the missing source types and the claims without a source link", () => {
    const items = buildReviewerChecklist(pkg, "nl");
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(byId.get("missing-execution-trace")?.cites).toEqual(["src-execution"]);
    expect(byId.get("missing-reviewer-decision")?.cites).toEqual(["review.status"]);
    expect(byId.get("missing-audit-trail")?.cites).toEqual(["ldv"]);
    expect(byId.get("missing-objection-route")?.cites).toEqual(["src-register"]);
    // claim-boundary links only to `unknown`; the tension links only to claims
    const unlinked = byId.get("claims-without-source-link")?.cites ?? [];
    expect(unlinked).toEqual(expect.arrayContaining(["claim-boundary", tensionClaim.id]));
    expect(unlinked).not.toContain("claim-facts");
  });

  it("(Mees) gives next verification steps tied to the facts, unknowns and tensions", () => {
    const items = buildReviewerChecklist(pkg, "nl");
    const verify = items.find((i) => i.id === "verify-fact-8");
    expect(verify?.cites).toEqual(["fact-8", "src-fixture"]);
    expect(verify?.text).toContain("https://github.com/govtechnl/");
    const confirm = items.find((i) => i.id === "next-unknown-0");
    expect(confirm?.cites).toEqual(["unknowns[0]"]);
    expect(confirm?.text).toContain(pkg.unknowns[0].nl);
    const tension = items.find((i) => i.id === `next-tension-${pkg.tensions[0].id}`);
    expect(tension?.cites).toEqual([pkg.tensions[0].id, ...pkg.tensions[0].between]);
  });

  it("the question that used to get the no-match card now gets the checklist", () => {
    // the curated router still has no card for it; the reviewer path does not use the router
    expect(routeQuestion(pkg, QUESTION_NL, "nl").route).toBe("no_match");
    expect(isReviewerImprovementQuestion(QUESTION_NL)).toBe(true);
    const items = buildReviewerChecklist(pkg, "nl");
    expect(items.length).toBeGreaterThan(3);
  });
});

describe("reviewer prompt", () => {
  it("sends the package in reviewer scope (tensions included) and the question, labelled as suggestions", () => {
    const req = buildReviewerAiRequest(pkg, QUESTION_EN, "en");
    expect(req.role).toBe("reviewer");
    expect(req.allowedClaimIds).toEqual(pkg.claims.map((c) => c.id));
    expect(req.allowedClaimIds).toContain(tensionClaim.id);
    expect(req.user).toContain(`- ${tensionClaim.id} [tension]`);
    expect(req.user).toContain(`- ${pkg.tensions[0].id}:`);
    expect(req.user).toContain(`Question: ${QUESTION_EN}`);
    expect(req.system).toContain("Suggestion for the expert to decide:");
    expect(req.system).toMatch(/Never judge eligibility/);
    expect(req.system).toMatch(/never say that a decision is or should be made/);
    expect(req.system).toMatch(/Do not invent facts/);
    expect(req.system).toMatch(/REVIEWER scope/);
  });
});

describe("POST /api/companion/ai in reviewer scope", () => {
  it("GET exposes only the provider kind, never a key", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
    expect(await (await GET()).json()).toEqual({ chat: null });

    vi.stubEnv("GREENPT_API_KEY", "super-secret-key");
    const body = await (await GET()).text();
    expect(JSON.parse(body)).toEqual({ chat: "greenpt" });
    expect(body).not.toContain("super-secret-key");
  });

  it("answers 503 without any provider (the checklist is then shown by the client)", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
    const res = await post(reviewerBody);
    expect(res.status).toBe(503);
  });

  it("accepts a reviewer answer that cites a tension claim, and sends the reviewer package", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          answer: "Suggestie voor de expert om te beslissen: bespreek de tegenstelling in claim-t-rni-residence.",
          claimIds: [tensionClaim.id],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await post(reviewerBody);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { mode: string; status: string; claimIds: string[] };
    expect(data).toMatchObject({ mode: "ai", status: "answered", claimIds: [tensionClaim.id] });
    const sent = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body)) as {
      system: string;
      user: string;
      allowedClaimIds: string[];
    };
    expect(sent.allowedClaimIds).toContain(tensionClaim.id);
    // the request is in Dutch, so the label is the Dutch one
    expect(sent.system).toContain("Suggestie voor de expert om te beslissen:");
  });

  it("validates reviewer answers: no id → missing_ids, invented id → invalid_ids", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ answer: "Een suggestie." }), { status: 200 })),
    );
    const noIds = await post(reviewerBody);
    expect(noIds.status).toBe(502);
    expect(await noIds.json()).toEqual({ status: "fallback", reason: "missing_ids" });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ answer: "Een suggestie.", claimIds: ["claim-made-up"] }), { status: 200 }),
      ),
    );
    const invented = await post(reviewerBody);
    expect(invented.status).toBe(502);
    expect(await invented.json()).toEqual({ status: "fallback", reason: "invalid_ids" });
  });

  it("a role of reviewer declared by the resident view (view resident, or any other view) is downgraded to resident", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    for (const view of ["resident", "admin"]) {
      const fetchMock = vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ answer: "ok", claimIds: [pkg.claims[0].id] }), { status: 200 }),
      );
      vi.stubGlobal("fetch", fetchMock);
      const res = await post({ ...reviewerBody, view, question: "welke regel?" });
      expect(res.status).toBe(200);
      const sent = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body)) as {
        system: string;
        allowedClaimIds: string[];
      };
      // resident scope: no reviewer-only claim is offered, and the reviewer prompt is not used
      expect(sent.allowedClaimIds).not.toContain(tensionClaim.id);
      expect(sent.system).not.toContain("REVIEWER scope");
    }
  });

  it("a bare role of reviewer with no declared view is downgraded to resident (no tension claims)", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ answer: "ok", claimIds: [tensionClaim.id] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ slug: MEES, lang: "nl", question: "welke regel?", role: "reviewer" });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "invalid_ids" });
  });

  it("a resident-downgraded request that cites a tension claim is rejected (invalid_ids)", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ answer: "ok", claimIds: [tensionClaim.id] }), { status: 200 }),
      ),
    );
    const res = await post({ ...reviewerBody, view: "resident", question: "welke regel?" });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ status: "fallback", reason: "invalid_ids" });
  });

  it("hand-offs still apply in reviewer scope: distress never reaches the provider", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ ...reviewerBody, question: "Ik ben wanhopig. Wat kan ik meer doen?" });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ status: "handoff", kind: "handoff_distress" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("identifiers are still refused in reviewer scope before any network call", async () => {
    vi.stubEnv("GREENPT_API_KEY", "");
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ ...reviewerBody, question: "Wat meer? bsn 123456789" });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
