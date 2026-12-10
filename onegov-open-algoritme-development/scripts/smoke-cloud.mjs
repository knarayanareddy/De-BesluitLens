#!/usr/bin/env node
/**
 * Live NL/EN smoke test for the OPTIONAL cloud loop — including the full
 * synthetic journey: Fish speaks → STT transcribes (GreenPT green-s when
 * GREENPT_API_KEY is set, otherwise Fish via OpenRouter) → GreenPT answers →
 * Fish speaks the answer.
 *
 * This is the only test in the repo that contacts live services, and it
 * runs only when you start a server with real keys and run this script.
 * Everything in `npm test` and both Playwright modes uses mocked providers.
 *
 * Prerequisites:
 *   1. A running server started WITH keys in its environment:
 *        npm run build && GREENPT_API_KEY=… OPENROUTER_API_KEY=… npm run start
 *   2. The SAME keys exported in the shell that runs this script (they are
 *      only read here to decide skip-vs-run; they are never printed).
 *   3. Optional: SMOKE_AUDIO=/path/to/clip.wav  (your own synthetic clip)
 *      Optional: SMOKE_URL=http://localhost:3000
 *
 * Usage:
 *   node scripts/smoke-cloud.mjs
 *
 * The voice endpoints require a same-origin Origin header (demo access
 * restriction); this script sends one derived from SMOKE_URL.
 *
 * Without keys the script prints SKIP lines and exits 0 (the documented
 * keyless behaviour). Output: per-call provider, HTTP status, response time
 * and sizes, failure details, plus a pronunciation comparison of the
 * synthetic round trip. All spoken text is synthetic; no keys are ever
 * printed.
 */
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BASE = (process.env.SMOKE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const ORIGIN = new URL(BASE).origin;
const GREENPT_KEY = process.env.GREENPT_API_KEY?.trim();
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY?.trim();
const AUDIO = process.env.SMOKE_AUDIO?.trim();
const SLUG = "gezag-niet-te-bepalen";
/** Which STT provider the server uses (mirrors sttProvider in cloud.ts). */
const sttLabel = GREENPT_KEY ? "GreenPT green-s, EU" : "OpenRouter Fish Transcribe 2 Pro";

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}
function skip(name, why) {
  results.push({ name, ok: true, skipped: true, detail: why });
  console.log(`SKIP  ${name} — ${why}`);
}
async function timed(label, fn) {
  const t0 = Date.now();
  try {
    const out = await fn();
    const ms = Date.now() - t0;
    return { ok: true, ms, out };
  } catch (e) {
    const ms = Date.now() - t0;
    record(label, false, `${ms} ms — ${e.message}`);
    return { ok: false, ms, out: null };
  }
}
/** Normalised character stream for a rough pronunciation/wording comparison. */
function norm(s) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}
function compare(original, transcript) {
  const a = norm(original).split(" ");
  const b = new Set(norm(transcript).split(" "));
  const hit = a.filter((w) => b.has(w)).length;
  return `${hit}/${a.length} words recovered`;
}

async function chat(lang, question) {
  const res = await fetch(`${BASE}/api/companion/ai`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ slug: SLUG, lang, question }),
  });
  const body = await res.json().catch(() => null);
  if (res.status !== 200 || body?.status !== "answered" || typeof body.answer !== "string" || !body.answer.trim()) {
    throw new Error(`status ${res.status} ${JSON.stringify(body)?.slice(0, 200)}`);
  }
  return body;
}

async function tts(text, lang) {
  const res = await fetch(`${BASE}/api/companion/speech`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ text, lang }),
  });
  if (res.status !== 200) {
    throw new Error(`status ${res.status} ${(await res.text()).slice(0, 200)}`);
  }
  const type = res.headers.get("content-type") ?? "";
  const bytes = Buffer.from(await res.arrayBuffer());
  if (!type.startsWith("audio/") || bytes.length < 500) {
    throw new Error(`expected audio bytes, got content-type=${type} length=${bytes.length}`);
  }
  return { type, bytes };
}

/**
 * Dictation through the server's STT route. The server picks GreenPT
 * (GREENPT_API_KEY, EU) or the OpenRouter fallback; the route answers
 * 503 "unavailable" when neither is configured.
 */
async function stt(bytes, filename, lang) {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "audio/mpeg" }), filename);
  form.append("lang", lang);
  const res = await fetch(`${BASE}/api/companion/transcribe`, {
    method: "POST",
    headers: { origin: ORIGIN },
    body: form,
  });
  const body = await res.json().catch(() => null);
  if (res.status !== 200 || body?.status !== "ok" || !body.text?.trim()) {
    throw new Error(`status ${res.status} ${JSON.stringify(body)?.slice(0, 200)}`);
  }
  return body.text;
}

console.log(`BesluitLens cloud smoke against ${BASE} (origin ${ORIGIN})`);
if (!GREENPT_KEY && !OPENROUTER_KEY) {
  console.log("No GREENPT_API_KEY / OPENROUTER_API_KEY in this environment.");
}

// --- chat: NL + EN through GreenPT -----------------------------------------
if (GREENPT_KEY) {
  for (const [lang, question] of [
    ["nl", "Mag de burger bezwaar maken tegen dit voorbeeld?"],
    ["en", "Can the applicant object to this example?"],
  ]) {
    const r = await timed(`chat ${lang.toUpperCase()} (GreenPT)`, async () => chat(lang, question));
    if (r.ok) {
      const a = r.out;
      record(
        `chat ${lang.toUpperCase()} (GreenPT)`,
        true,
        `${r.ms} ms, answer ${a.answer.length} chars, ${a.claimIds?.length ?? 0} claim id(s); "${a.answer.slice(0, 120)}…"`,
      );
    }
  }
} else {
  skip("chat NL/EN (GreenPT)", "no GREENPT_API_KEY");
}

// --- TTS standalone: NL + EN through OpenRouter / Fish Audio S3 Pro --------
const ttsTexts = {
  nl: "Dit is een test van de voorleesfunctie, met de voorbehouden zoals getoond.",
  en: "This is a test of the read-aloud feature, with the qualifications as shown.",
};
if (OPENROUTER_KEY) {
  for (const lang of ["nl", "en"]) {
    const r = await timed(`tts ${lang.toUpperCase()} (OpenRouter/Fish S3 Pro)`, async () => tts(ttsTexts[lang], lang));
    if (r.ok) {
      record(
        `tts ${lang.toUpperCase()} (OpenRouter/Fish S3 Pro)`,
        true,
        `${r.ms} ms, ${r.out.bytes.length} audio bytes (${r.out.type})`,
      );
    }
  }
} else {
  skip("tts NL/EN (OpenRouter/Fish S3 Pro)", "no OPENROUTER_API_KEY");
}

// --- FULL JOURNEY: speak → transcript → GreenPT answer → Fish playback ------
// Synthetic round trip: the TTS audio IS the STT input, so no real-person
// audio or transcript is ever involved.
const journeyQuestions = {
  nl: "Mag de burger bezwaar maken tegen dit voorbeeld?",
  en: "Can the applicant object to this example?",
};
if (GREENPT_KEY && OPENROUTER_KEY) {
  for (const lang of ["nl", "en"]) {
    const q = journeyQuestions[lang];
    const label = `journey ${lang.toUpperCase()}`;
    const tmp = mkdtempSync(join(tmpdir(), "besluitlens-smoke-"));
    try {
      // 1) Fish speaks the question (mp3 — also live-tests the mp3 format).
      const speak = await timed(`${label}/1 speak (Fish S3 Pro)`, () => tts(q, lang));
      if (!speak.ok) continue;
      const mp3Path = join(tmp, `journey-${lang}.mp3`);
      writeFileSync(mp3Path, speak.out.bytes);

      // 2) The server's STT transcribes that same audio (mp3 input, language
      //    hint): GreenPT green-s when GREENPT_API_KEY is set, else Fish.
      const heard = await timed(`${label}/2 transcript (${sttLabel})`, () =>
        stt(speak.out.bytes, `journey-${lang}.mp3`, lang),
      );
      if (!heard.ok) continue;
      record(
        `${label}/2 transcript (${sttLabel})`,
        true,
        `${heard.ms} ms — "${heard.out.slice(0, 140)}" [${compare(q, heard.out)}]`,
      );

      // 3) GreenPT answers the transcript (the resident's confirmed question).
      const answer = await timed(`${label}/3 answer (GreenPT)`, () => chat(lang, heard.out.trim()));
      if (!answer.ok) continue;
      record(
        `${label}/3 answer`,
        true,
        `${answer.ms} ms, ${answer.out.answer.length} chars, ${answer.out.claimIds?.length ?? 0} claim id(s); "${answer.out.answer.slice(0, 120)}…"`,
      );

      // 4) Fish plays the answer (spoken text = displayed answer text).
      const play = await timed(`${label}/4 playback (Fish S3 Pro)`, () => tts(answer.out.answer, lang));
      if (!play.ok) continue;
      record(
        `${label}/4 playback`,
        true,
        `${play.ms} ms, ${play.out.bytes.length} audio bytes (${play.out.type})`,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
} else {
  skip(
    "journey NL/EN (speak → transcript → answer → playback)",
    !GREENPT_KEY ? "no GREENPT_API_KEY" : "no OPENROUTER_API_KEY",
  );
}

// --- STT (dictation) of an operator-supplied synthetic clip ----------------
// GreenPT green-s (EU) when GREENPT_API_KEY is set; Fish via OpenRouter otherwise.
if ((GREENPT_KEY || OPENROUTER_KEY) && AUDIO) {
  const r = await timed(`stt of supplied clip (${sttLabel})`, async () => {
    const bytes = readFileSync(AUDIO);
    const lang = AUDIO.includes("-en") ? "en" : "nl";
    return stt(bytes, AUDIO.split("/").pop() ?? "clip.wav", lang);
  });
  if (r.ok) {
    record(
      `stt of supplied clip (${sttLabel})`,
      true,
      `${r.ms} ms — transcript ${r.out.length} chars: "${r.out.slice(0, 120)}"`,
    );
  }
} else {
  skip(
    `stt of supplied clip (${sttLabel})`,
    !GREENPT_KEY && !OPENROUTER_KEY ? "no GREENPT_API_KEY / OPENROUTER_API_KEY" : "set SMOKE_AUDIO=/path/to/synthetic-clip to test another format (e.g. wav/webm)",
  );
}

const failed = results.filter((r) => !r.ok);
const live = results.filter((r) => !r.skipped);
console.log(
  `\nSummary: ${results.length} checked, ${live.length} used LIVE services, ${failed.length} failed.` +
    (live.length === 0 ? " Nothing live was contacted." : ""),
);
if (failed.length > 0) {
  console.log("Failures (no keys or transcripts printed):");
  for (const f of failed) console.log(`  - ${f.name}: ${f.detail}`);
}
process.exit(failed.length === 0 ? 0 : 1);
