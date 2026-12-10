/**
 * Optional text-to-speech for the displayed answer text.
 *
 * Speaks EXACTLY the string the resident sees: the client sends the turn's
 * answer verbatim, so qualifications in the audio match the screen. The
 * server forwards to OpenRouter's documented /api/v1/audio/speech endpoint
 * (Fish Audio S3 Pro; default model is the free `:free` variant) and streams
 * the raw audio bytes back — the standard untimed response is audio, not
 * JSON. Keys stay server-side; the text is never logged or stored. When the
 * feature is off or fails, the client falls back to the browser's own
 * speech synthesis with the same text.
 *
 * Access is demo-restricted the same way as the transcription route
 * (`originAllowed`: same-origin Origin required — see rate-limit.ts);
 * these are not authentication, not duration enforcement and not a global
 * spending limit — see the README's production requirements.
 *
 * Status contract:
 *   200 audio bytes (Content-Type from the provider, audio/mpeg for mp3)
 *   400 {status:"bad_request" | "text_too_long"}
 *   403 {status:"origin_not_allowed"} — missing/foreign Origin (demo
 *       access restriction; browser requests carry Origin automatically)
 *   429 {status:"rate_limited"[, scope:"daily"]} — per-client window, daily
 *       budget, or the provider's own 429
 *   502 {status:"fallback", reason}— provider auth/credits/error/timeout
 *   503 {status:"unavailable"}     — no OPENROUTER_API_KEY (the default)
 */
import {
  MAX_TTS_CHARS,
  providerErrorResponse,
  ttsConfig,
  ttsSynthesize,
} from "@/lib/companion/cloud";
import { clientKey, createRateLimiter, dailyLimiter, originAllowed } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Per-client budget for synthesis calls (30/minute). */
const speechLimiter = createRateLimiter(30, 60_000);
/** Per-process daily budget: bounds total synthesis calls across identities. */
const daily = dailyLimiter();

function json(body: unknown, status: number): Response {
  return Response.json(body, { status });
}

export async function POST(req: Request): Promise<Response> {
  // Demo access restriction first: same-origin (or configured allowlist).
  if (!originAllowed(req)) return json({ status: "origin_not_allowed" }, 403);
  const cfg = ttsConfig();
  if (!cfg.enabled) return json({ status: "unavailable" }, 503);
  if (!speechLimiter(clientKey(req))) return json({ status: "rate_limited" }, 429);
  if (!daily.speech("global")) return json({ status: "rate_limited", scope: "daily" }, 429);

  let body: { text?: unknown; lang?: unknown };
  try {
    const parsed: unknown = await req.json();
    // `null` or a non-object payload is a bad request, not a crash.
    body = typeof parsed === "object" && parsed !== null ? (parsed as typeof body) : {};
  } catch {
    return json({ status: "bad_request" }, 400);
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) return json({ status: "bad_request" }, 400);
  if (text.length > MAX_TTS_CHARS) return json({ status: "text_too_long" }, 400);

  try {
    const { bytes, contentType } = await ttsSynthesize(cfg, text);
    // Raw audio passthrough — never JSON, never logged.
    return new Response(bytes, {
      headers: {
        "content-type": contentType,
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return providerErrorResponse(e);
  }
}
