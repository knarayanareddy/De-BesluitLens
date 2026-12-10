/**
 * Optional AI answers for the companion. See src/lib/companion/ai.ts and
 * src/lib/companion/cloud.ts.
 *
 * Provider selection (both optional, curated answers are the fallback):
 *   1. GreenPT chat completions when GREENPT_API_KEY is set (documented
 *      OpenAI-compatible schema, server-side key only).
 *   2. The operator's generic endpoint (BESLUITLENS_AI_*) otherwise.
 *   3. Neither → 503: the default; the client keeps curated answers.
 *
 * Status codes are the contract with the client:
 *   200 {mode:"ai", status:"answered", answer, claimIds, sourceVersion}
 *   400 {status:"contains_identifier"}   — refused before any network call
 *   422 {status:"handoff", kind}         — own case, legal advice, distress or
 *       out of scope: routed to a person by the deterministic router, never
 *       sent to a provider. Metis (see below) can add a hand-off after the
 *       deterministic router passed; that one call is charged first.
 *   404 {status:"unknown_case"}
 *   429 {status:"rate_limited"}          — per-client limit (this app) or the
 *       provider's own 429, before any answer is produced
 *   503 {mode:"ai", status:"unavailable"} — AI not configured (the default)
 *   502 {status:"fallback", reason?}     — provider error / credits / auth /
 *       timeout, or an answer whose evidence ids are missing / not in this
 *       package (rejected as a whole; the client then shows the curated
 *       answer — never an unsourced pass)
 *       Metis support check (GREENPT_API_KEY set, BESLUITLENS_METIS_SUPPORT
 *       not "off"): reason "unsupported_answer" when the cited claims do not
 *       support the answer (p < 0.5), "support_check_failed" when the check
 *       itself fails. The response carries no extra field, so its shape is
 *       unchanged.
 *
 * The request lists the package's allowed claim ids; acceptance requires at
 * least one existing id. Id validation proves existence only, not entailment.
 * The question and the model's answer are never written to logs.
 *
 * Scope (W12): the body may carry `role: "resident" | "reviewer"`; it defaults
 * to "resident". That default is deliberate — a caller that forgets cannot get
 * more than a resident sees. Read this correctly: `role` is a DECLARED DEMO
 * SCOPE, NOT AN AUTHENTICATED IDENTITY. There is no authentication here, no
 * accounts, no sessions and no server-side identity; the role switcher is client
 * state. This is not access control, not RBAC and not a security boundary. What
 * it is: a context boundary — a resident-scoped request is never assembled with
 * reviewer-only units (the tensions), and a response that cites one is rejected
 * whole rather than filtered into an unsourced acceptance.
 *
 * Reviewer scope (see lib/companion/reviewer-mode.ts): `role: "reviewer"` is
 * downgraded to "resident" when `view` is present and not "reviewer" (the
 * resident companion sends view "resident"). The reviewer workspace sends
 * view "reviewer". Both fields are declared by the client: this is the same
 * kind of declared scope as before, not authentication.
 * GET returns the provider kind only ({chat: null | "greenpt" | "custom"}).
 */
import { buildPackage } from "@/lib/evidence/build";
import { isLang } from "@/lib/i18n";
import {
  aiConfig,
  buildAiRequest,
  MAX_QUESTION_CHARS,
  scopedPackage,
  validateAiAnswer,
  type CompanionRole,
} from "@/lib/companion/ai";
import {
  chatProvider,
  classifyProviderStatus,
  CloudError,
  greenptChat,
} from "@/lib/companion/cloud";
import { looksLikeIdentifier } from "@/lib/companion/answers";
import { buildReviewerAiRequest } from "@/lib/companion/reviewer-mode";
import { classifyQuestion } from "@/lib/companion/handoff-router";
import {
  metisFlag,
  metisRouteQuestion,
  metisSupportP,
  SUPPORT_MIN_P,
} from "@/lib/companion/metis";
import { clientKey, createRateLimiter, dailyLimiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Per-client outbound-call budget for this endpoint (60 questions/minute). */
const askLimiter = createRateLimiter(60, 60_000);
/** Per-process daily budget: bounds total spending across all identities. */
const daily = dailyLimiter();

function json(body: unknown, status: number): Response {
  return Response.json(body, { status });
}

/**
 * Capability only, for the reviewer workspace to show or hide its AI option.
 * Same information the layout already passes to the resident companion: the
 * provider kind, never a key.
 */
export function GET(): Response {
  const provider = chatProvider();
  return json({ chat: provider ? (provider.kind === "greenpt" ? "greenpt" : "custom") : null }, 200);
}

export async function POST(req: Request): Promise<Response> {
  const provider = chatProvider();
  if (!provider) {
    return json({ mode: "ai", status: "unavailable" }, 503);
  }

  let body: { slug?: unknown; lang?: unknown; question?: unknown; role?: unknown; view?: unknown };
  try {
    const parsed: unknown = await req.json();
    // `null` or a non-object payload is a bad request, not a crash.
    body = typeof parsed === "object" && parsed !== null ? (parsed as typeof body) : {};
  } catch {
    return json({ status: "bad_request" }, 400);
  }
  const lang = typeof body.lang === "string" && isLang(body.lang) ? body.lang : null;
  const slug = typeof body.slug === "string" ? body.slug.slice(0, 200) : "";
  const question = typeof body.question === "string" ? body.question.slice(0, MAX_QUESTION_CHARS + 1) : "";
  // Unknown values fall back to the narrowest scope, never to the widest. A
  // role of "reviewer" is downgraded to "resident" when the request declares
  // any view other than "reviewer" (the resident companion always declares
  // view "resident"). A bare role "reviewer" with no view keeps the reviewer
  // scope, as before (see companion-scope.test.ts).
  const declaredView = body.view === undefined ? "reviewer" : body.view;
  const role: CompanionRole = body.role === "reviewer" && declaredView === "reviewer" ? "reviewer" : "resident";
  if (!lang || !question.trim()) return json({ status: "bad_request" }, 400);
  if (question.length > MAX_QUESTION_CHARS) return json({ status: "question_too_long" }, 400);
  // Privacy: refuse obvious identifiers before anything leaves this server.
  if (looksLikeIdentifier(question)) return json({ status: "contains_identifier" }, 400);
  // Hand-offs never reach the provider: the same deterministic classifier the
  // curated route uses decides, before any budget or network use.
  const kind = classifyQuestion(question, lang);
  if (kind !== "answer") return json({ status: "handoff", kind }, 422);

  const pkg = buildPackage(decodeURIComponent(slug));
  if (!pkg) return json({ status: "unknown_case" }, 404);

  // Spending control: count the outbound call before making it — per-client
  // window first (shared bucket unless a trusted edge is configured), then
  // the per-process daily budget that bounds total spend. Every Metis call
  // passes the same check as a chat call.
  const client = clientKey(req);
  const spend = (): boolean => askLimiter(client) && daily.ai("global");
  const metisOn = provider.kind === "greenpt";

  // Second opinion, stage 1 (GreenPT Metis, key present and not switched off):
  // a question the deterministic router passed may still be an own-case,
  // legal-advice or distress question. A Metis hand-off is the same 422.
  // A Metis ERROR does not block: the question goes on to chat as before, and
  // the support check on the answer (stage 3, below) still gates what is shown. Only
  // a successful routing answer can hand a question off.
  if (metisOn && metisFlag("BESLUITLENS_METIS_ROUTER")) {
    if (!spend()) return json({ status: "rate_limited" }, 429);
    const routed = await metisRouteQuestion(question).catch(() => "answer" as const);
    if (routed !== "answer") return json({ status: "handoff", kind: routed }, 422);
  }
  if (!askLimiter(client)) return json({ status: "rate_limited" }, 429);
  if (!daily.ai("global")) return json({ status: "rate_limited", scope: "daily" }, 429);

  const { system, user, allowedClaimIds } =
    role === "reviewer" ? buildReviewerAiRequest(pkg, question, lang) : buildAiRequest(pkg, question, lang, "resident");
  try {
    let data: unknown;
    if (provider.kind === "greenpt") {
      // A provider-side retry (see greenptChat) is a second outbound call, so
      // it must pass the same budgets as the original question.
      data = await greenptChat(provider.cfg, {
        system,
        user,
        allowRetry: spend,
      });
    } else {
      const res = await fetch(provider.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(provider.apiKey ? { authorization: `Bearer ${provider.apiKey}` } : {}),
        },
        body: JSON.stringify({ model: provider.model, system, user, allowedClaimIds }),
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (res.status === 429) return json({ status: "rate_limited" }, 429);
      if (!res.ok) {
        // 502 with the classified reason (provider_error for plain 5xx, as
        // before; auth/credits surfaced when the provider reports them).
        return json({ status: "fallback", reason: classifyProviderStatus(res.status) }, 502);
      }
      data = await res.json();
    }
    // Missing/invalid evidence ids reject the whole answer (502 → curated
    // fallback). Ids are never silently filtered into an unsourced acceptance.
    const check = validateAiAnswer(data, pkg, role);
    if (!check.ok) return json({ status: "fallback", reason: check.reason }, 502);
    // Stage 3, support check (GreenPT Metis, key present and not switched off):
    // one call on the answer and its cited claims. Below 0.5 — or when the
    // check itself fails — the answer is refused and the curated answer shown.
    if (metisOn && metisFlag("BESLUITLENS_METIS_SUPPORT")) {
      if (!spend()) return json({ status: "rate_limited" }, 429);
      const cited = scopedPackage(pkg, role)
        .claims.filter((c) => check.claimIds.includes(c.id))
        .map((c) => ({ id: c.id, text: c.text[lang] }));
      let supported: number;
      try {
        supported = await metisSupportP(check.answer, cited);
      } catch {
        return json({ status: "fallback", reason: "support_check_failed" }, 502);
      }
      if (supported < SUPPORT_MIN_P) return json({ status: "fallback", reason: "unsupported_answer" }, 502);
    }
    return json(
      {
        mode: "ai",
        status: "answered",
        answer: check.answer,
        claimIds: check.claimIds,
        sourceVersion: pkg.packageId,
      },
      200,
    );
  } catch (e) {
    const reason = e instanceof CloudError ? e.reason : "network_error";
    if (reason === "rate_limited") return json({ status: "rate_limited" }, 429);
    return json({ status: "fallback", reason }, 502);
  }
}
