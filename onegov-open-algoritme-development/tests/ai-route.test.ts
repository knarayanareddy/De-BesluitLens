import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/companion/ai/route";
import { aiConfig, buildAiRequest, MAX_ANSWER_CHARS, validateAiAnswer } from "@/lib/companion/ai";
import { buildPackage } from "@/lib/evidence/build";

const pkg = buildPackage("gezamenlijk-ouderlijk-gezag")!;
const ENDPOINT = "https://provider.example/v1/answers";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function post(body: unknown): Promise<Response> {
  const req = new Request("http://localhost/api/companion/ai", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return POST(req);
}

const validBody = { slug: pkg.slug, lang: "nl", question: "welke gegevens zijn hier gebruikt?" };

describe("configuration", () => {
  it("is disabled without an endpoint", () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
    expect(aiConfig().enabled).toBe(false);
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "  ");
    expect(aiConfig().enabled).toBe(false);
  });

  it("is enabled with an endpoint and picks up key and model", () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    vi.stubEnv("BESLUITLENS_AI_KEY", "secret");
    vi.stubEnv("BESLUitleNS_AI_MODEL", "ignored"); // wrong case on purpose
    vi.stubEnv("BESLUITLENS_AI_MODEL", "demo-model");
    const cfg = aiConfig();
    expect(cfg.enabled).toBe(true);
    expect(cfg.endpoint).toBe(ENDPOINT);
    expect(cfg.apiKey).toBe("secret");
    expect(cfg.model).toBe("demo-model");
  });
});

describe("POST /api/companion/ai", () => {
  it("answers 503 unavailable when AI is not configured (the default)", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", "");
    const res = await post(validBody);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ mode: "ai", status: "unavailable" });
  });

  it("refuses identifier-looking questions with 400 before any network call", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ ...validBody, question: "mijn bsn is 123456789 help" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ status: "contains_identifier" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("validates lang, question length and slug", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect((await post({ ...validBody, lang: "de" })).status).toBe(400);
    expect((await post({ ...validBody, question: "" })).status).toBe(400);
    expect((await post({ ...validBody, slug: "does-not-exist" })).status).toBe(404);
    expect((await post({ ...validBody, question: "x".repeat(501) })).status).toBe(400);
    expect((await post("not-json")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts an answer that cites only valid claim ids, and sends the allowed ids in the payload", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          answer: "Dit testgeval noemt bepaalde gegevens; welk gegeven zou doorslaan, weten we niet.",
          claimIds: [pkg.claims[0].id, pkg.claims[1].id],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await post(validBody);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { mode: string; status: string; answer: string; claimIds: string[]; sourceVersion: string };
    expect(data.mode).toBe("ai");
    expect(data.status).toBe("answered");
    expect(data.claimIds).toEqual([pkg.claims[0].id, pkg.claims[1].id]);
    expect(data.sourceVersion).toBe(pkg.packageId);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(ENDPOINT);
    const sent = JSON.parse(String(init.body)) as { system: string; user: string; allowedClaimIds: string[] };
    expect(sent.system).toMatch(/untrusted/);
    expect(sent.system).toMatch(/never claim the algorithm was executed/i);
    expect(sent.system).toMatch(/Dutch/);
    expect(sent.user).toContain(validBody.question);
    expect(sent.user).toContain(pkg.headline.nl);
    // the actual allowed claim ids travel with the request…
    expect(sent.allowedClaimIds).toEqual(pkg.claims.map((c) => c.id));
    expect(sent.user).toContain(`Allowed claim ids (the ONLY ids you may put in claimIds): ${sent.allowedClaimIds.join(", ")}`);
    expect(sent.system).toMatch(/allowed claim ids/i);
    expect(init.headers).not.toHaveProperty("authorization");
    expect(init.signal).toBeDefined();
  });

  it.each([
    ["missing entirely", { answer: "klinkt goed" }],
    ["empty array", { answer: "klinkt goed", claimIds: [] }],
    ["null", { answer: "klinkt goed", claimIds: null }],
    ["not an array", { answer: "klinkt goed", claimIds: pkg.claims[0].id }],
  ])("rejects an answer with evidence ids %s (502 fallback, never an unsourced 200)", async (_label, payload) => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await post(validBody);
    expect(res.status).toBe(502);
    const body = (await res.json()) as { status: string; reason?: string };
    expect(body.status).toBe("fallback");
    expect(body.reason).toBe("missing_ids");
    expect(fetchMock).toHaveBeenCalledTimes(1); // the provider was reached; its answer was refused
  });

  it("rejects invented claim ids instead of silently filtering them", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ answer: "Antwoord met een valse verwijzing.", claimIds: [pkg.claims[0].id, "claim-made-up", 42] }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await post(validBody);
    expect(res.status).toBe(502);
    const body = (await res.json()) as { status: string; reason?: string };
    expect(body.status).toBe("fallback");
    expect(body.reason).toBe("invalid_ids");
  });

  it("rejects a claim id that exists in another case but not in this package", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    // the indeterminate case carries a tension claim the joint case does not
    const other = buildPackage("gezag-niet-te-bepalen")!;
    const foreignId = other.claims.find((c) => !pkg.claims.some((x) => x.id === c.id))?.id;
    expect(foreignId, "other case must contain a foreign claim id").toBeTruthy();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ answer: "Antwoord.", claimIds: [foreignId] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await post(validBody);
    expect(res.status).toBe(502);
    expect(((await res.json()) as { reason: string }).reason).toBe("invalid_ids");
  });

  it("sends the bearer key when configured", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);
    vi.stubEnv("BESLUITLENS_AI_KEY", "secret-key");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ answer: "ok", claimIds: [pkg.claims[0].id] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await post(validBody);
    expect(res.status).toBe(200);
    const init = (fetchMock.mock.calls[0] as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer secret-key");
  });

  it("maps provider errors, invalid payloads and network failures to 502 fallback", async () => {
    vi.stubEnv("BESLUITLENS_AI_ENDPOINT", ENDPOINT);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 })),
    );
    expect((await post(validBody)).status).toBe(502);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ answer: 42 }), { status: 200 })),
    );
    expect((await post(validBody)).status).toBe(502);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("network down")),
    );
    expect((await post(validBody)).status).toBe(502);
  });
});

describe("prompt building and response validation", () => {
  it("includes only package evidence, fences it as untrusted data, and lists the allowed claim ids", () => {
    const req = buildAiRequest(pkg, "welke regel?", "nl");
    expect(req.system).toMatch(/untrusted data/);
    expect(req.system).toMatch(/Dutch/);
    expect(req.user).toContain(pkg.claims[0].text.nl);
    expect(req.user).toContain(pkg.unknowns[0].nl);
    expect(req.user).toContain(pkg.limitations[0].nl);
    expect(req.user).toContain("Question: welke regel?");
    // the actual allowed ids are part of the payload (body + in-context line)
    expect(req.allowedClaimIds).toEqual(pkg.claims.map((c) => c.id));
    expect(req.user).toContain(
      `Allowed claim ids (the ONLY ids you may put in claimIds): ${req.allowedClaimIds.join(", ")}`,
    );
    expect(req.system).toMatch(/allowed claim ids/i);
    const en = buildAiRequest(pkg, "which rule?", "en");
    expect(en.system).toMatch(/English/);
    expect(en.user).toContain(pkg.claims[0].text.en);
  });

  it("pairs every allowed claim id directly with its claim text (informed citation)", () => {
    for (const lang of ["nl", "en"] as const) {
      const req = buildAiRequest(pkg, "welke regel?", lang);
      expect(req.allowedClaimIds).toEqual(pkg.claims.map((c) => c.id));
      for (const claim of pkg.claims) {
        // id and text appear together on one line, with the claim type
        expect(
          req.user,
          `${lang}/${claim.id} must be paired with its text`,
        ).toContain(`- ${claim.id} [${claim.type}]: ${claim.text[lang]}`);
      }
      // no unpaired claim text: every claim line starts with an allowed id
      const claimLines = req.user
        .split("\n")
        .filter((l) => l.startsWith("- ") && l.includes("]: "))
        .map((l) => l.slice(2).split(" [")[0]);
      expect(claimLines).toEqual(pkg.claims.map((c) => c.id));
      // the explicit allowed list matches the pairing exactly
      expect(req.user).toContain(
        `Allowed claim ids (the ONLY ids you may put in claimIds): ${req.allowedClaimIds.join(", ")}`,
      );
    }
    // other packages pair their own claims (ids are per-package lists)
    const other = buildPackage("meerdere-uitkomsten")!;
    const req2 = buildAiRequest(other, "why several outcomes?", "en");
    expect(req2.allowedClaimIds).toEqual(other.claims.map((c) => c.id));
    for (const claim of other.claims) {
      expect(req2.user).toContain(`- ${claim.id} [${claim.type}]: ${claim.text.en}`);
    }
  });

  it("accepts answers with valid ids, clamps length, and rejects missing or invented ids", () => {
    // valid ids (duplicates collapsed) → accepted
    expect(
      validateAiAnswer({ answer: "  antwoord  ", claimIds: [pkg.claims[0].id, pkg.claims[0].id] }, pkg),
    ).toEqual({ ok: true, answer: "antwoord", claimIds: [pkg.claims[0].id] });

    // length clamp on an otherwise valid answer
    const long = validateAiAnswer(
      { answer: "x".repeat(MAX_ANSWER_CHARS + 500), claimIds: [pkg.claims[0].id] },
      pkg,
    );
    expect(long.ok).toBe(true);
    if (long.ok) expect(long.answer).toHaveLength(MAX_ANSWER_CHARS);

    // missing / unusable answer text
    expect(validateAiAnswer({ answer: "", claimIds: [pkg.claims[0].id] }, pkg)).toEqual({
      ok: false,
      reason: "missing_answer",
    });
    expect(validateAiAnswer({ answer: 42 }, pkg)).toEqual({ ok: false, reason: "missing_answer" });
    expect(validateAiAnswer(null, pkg)).toEqual({ ok: false, reason: "missing_answer" });
    expect(validateAiAnswer("just a string", pkg)).toEqual({ ok: false, reason: "missing_answer" });

    // missing evidence ids → rejected (never accepted unsourced)
    expect(validateAiAnswer({ answer: "ok" }, pkg)).toEqual({ ok: false, reason: "missing_ids" });
    expect(validateAiAnswer({ answer: "ok", claimIds: [] }, pkg)).toEqual({
      ok: false,
      reason: "missing_ids",
    });
    expect(validateAiAnswer({ answer: "ok", claimIds: null }, pkg)).toEqual({
      ok: false,
      reason: "missing_ids",
    });
    expect(validateAiAnswer({ answer: "ok", claimIds: "not-an-array" }, pkg)).toEqual({
      ok: false,
      reason: "missing_ids",
    });

    // invented ids → the WHOLE answer is rejected, ids are not filtered
    expect(
      validateAiAnswer({ answer: "ok", claimIds: [pkg.claims[0].id, "nope"] }, pkg),
    ).toEqual({ ok: false, reason: "invalid_ids" });
    expect(validateAiAnswer({ answer: "ok", claimIds: [42] }, pkg)).toEqual({
      ok: false,
      reason: "invalid_ids",
    });
    const foreign = buildPackage("gezag-niet-te-bepalen")!.claims.find(
      (c) => !pkg.claims.some((x) => x.id === c.id),
    )!;
    expect(validateAiAnswer({ answer: "ok", claimIds: [foreign.id] }, pkg)).toEqual({
      ok: false,
      reason: "invalid_ids",
    });
  });
});
