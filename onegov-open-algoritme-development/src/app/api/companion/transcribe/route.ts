/**
 * Optional speech-to-text for short recorded questions (Dutch and English).
 *
 * The browser stops recording after 30 s (a client-side convenience only —
 * audio duration is **not** verified server-side) and posts the clip as
 * multipart form data. Access is demo-restricted (`originAllowed`: a
 * same-origin `Origin` header is required — see rate-limit.ts) and
 * server-enforced bounds on what this route will accept and forward are: a
 * 1 MB per-request size cap (413) and per-process daily budgets for request
 * count and total audio bytes (429 scope "daily"). **These controls do not
 * enforce audio duration and are not a global spending limit** — counters
 * are per process; see the README's production requirements (decoded-
 * duration validation, shared persistent abuse controls) for public
 * deployment.
 *
 * The raw audio is forwarded to GreenPT's EU speech-to-text endpoint
 * (`POST /listen`, model `green-s`) when GREENPT_API_KEY is set; otherwise to
 * OpenRouter's `POST /audio/transcriptions` with Fish Audio's
 * `fish-audio/transcribe-2-pro:free` (sent exactly as configured, never
 * silently swapped for a paid model). Only the transcript text returns; it is
 * shown editable and must be confirmed by the resident before it becomes a
 * question — nothing is auto-submitted, stored or logged by this app. The
 * OpenRouter/Fish Audio fallback is **not guaranteed to be in the EU**.
 *
 * Status contract:
 *   200 {status:"ok", text}
 *   400 {status:"bad_request"}     — missing file / unsupported language
 *   403 {status:"origin_not_allowed"} — missing/foreign Origin (demo
 *       access restriction; browser requests carry Origin automatically)
 *   413 {status:"too_large"}       — over the 1 MB per-request cap
 *   429 {status:"rate_limited"[, scope:"daily"]} — per-client window, daily
 *       budget, or the provider's own 429
 *   502 {status:"fallback", reason}— provider auth/credits/error/timeout
 *   503 {status:"unavailable"}     — no GREENPT_API_KEY or OPENROUTER_API_KEY (the default)
 */
import {
  greenptTranscribe,
  MAX_AUDIO_BYTES,
  openrouterTranscribe,
  providerErrorResponse,
  sttProvider,
} from "@/lib/companion/cloud";
import { clientKey, createRateLimiter, dailyLimiter, originAllowed } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** Per-client budget: short questions only (20 recordings/minute). */
const transcribeLimiter = createRateLimiter(20, 60_000);
/** Per-process daily budgets: request count + total audio bytes forwarded. */
const daily = dailyLimiter();

function json(body: unknown, status: number): Response {
  return Response.json(body, { status });
}

export async function POST(req: Request): Promise<Response> {
  // Demo access restriction first: same-origin (or configured allowlist).
  if (!originAllowed(req)) return json({ status: "origin_not_allowed" }, 403);
  const provider = sttProvider();
  if (!provider) return json({ status: "unavailable" }, 503);
  if (!transcribeLimiter(clientKey(req))) return json({ status: "rate_limited" }, 429);
  if (!daily.transcribe("global")) return json({ status: "rate_limited", scope: "daily" }, 429);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json({ status: "bad_request" }, 400);
  }
  const lang = form.get("lang");
  if (lang !== "nl" && lang !== "en") return json({ status: "bad_request" }, 400);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return json({ status: "bad_request" }, 400);
  if (file.size > MAX_AUDIO_BYTES) return json({ status: "too_large" }, 413);
  // Spending safeguard (duration is not parsed): bound the total audio bytes
  // this process may forward per day, whatever the request's origin.
  if (!daily.audioBytes(file.size)) return json({ status: "rate_limited", scope: "daily" }, 429);

  const bytes = new Uint8Array(await file.arrayBuffer());
  // Keep the original filename (extension = format hint for the provider:
  // browser recordings are .webm; the smoke journey sends .mp3).
  const filename = file.name || "question.webm";
  // Audio MIME type for GreenPT's raw-body request (browser: audio/webm).
  const contentType = file.type.startsWith("audio/") ? file.type : "audio/webm";
  try {
    const text =
      provider.kind === "greenpt"
        ? await greenptTranscribe(provider.cfg, bytes, contentType, lang)
        : await openrouterTranscribe(provider.cfg, bytes, filename, lang);
    // Text only: the audio buffer is dropped here and never logged.
    return json({ status: "ok", text }, 200);
  } catch (e) {
    return providerErrorResponse(e);
  }
}
