#!/usr/bin/env node
/**
 * Build-time draft for the one manual check (R06, "which decisions use the
 * outcome?") on each stored Algoritmeregister snapshot.
 *
 * A language model (GreenPT chat, glm-5.3, temperature 0) proposes an answer
 * and quotes a passage from the register. The quote is checked mechanically: it
 * must be an exact substring of the named field's text, after the same
 * HTML-to-text conversion the app uses. If it is not, the suggestion becomes
 * "unclear" with quote null. Nothing here changes a check status: the output
 * always has humanConfirmed:false, and a person must confirm it.
 *
 * Usage (never echo the key):
 *   set -a; . ./.env.local; set +a; node scripts/draft-owner-suggestions.mjs
 * Without GREENPT_API_KEY the script exits 0 and leaves the committed file as it is.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENDPOINT = "https://api.greenpt.ai/v1/chat/completions";
const MODEL = "glm-5.3";
const OUT = join(root, "src/data/generated/owner-suggestions.json");
const SNAPSHOTS = ["src/data/generated/register-snapshot.json", "src/data/generated/register-snapshot-zorgtoeslag.json"];
const MAX_NOTE_WORDS = 40;
const SUGGESTIONS = ["yes", "no", "unclear"];

/** The manual check's question and fields, read from registration.ts (no TS import in plain Node). */
function manualCheck() {
  const src = readFileSync(join(root, "src/lib/registration.ts"), "utf8");
  const start = src.indexOf('id: "R06"');
  const end = src.indexOf('id: "R07"');
  if (start < 0 || end < 0) throw new Error("R06 block not found in registration.ts");
  const block = src.slice(start, end);
  const q = block.match(/question: \{ nl: "([^"]+)", en: "([^"]+)" \}/);
  const f = block.match(/fields: \[([^\]]+)\]/);
  if (!q || !f) throw new Error("R06 question or fields not found in registration.ts");
  const fields = [...f[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  // the manual check is the only one whose status can be "handmatig" for R06
  if (!block.includes('"handmatig"')) throw new Error("R06 is no longer the manual check");
  return { id: "R06", question: { nl: q[1], en: q[2] }, fields };
}

// --- same conversion as htmlToText / fieldText in src/lib/registration.ts ---
function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, "\u00a0")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}
function htmlToText(value) {
  if (typeof value !== "string" || !value) return "";
  let t = value.replace(/\u00a0/g, " ");
  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<li[^>]*>/gi, "\n- ").replace(/<\/li>/gi, "").replace(/<\/(p|div|ul|ol)>/gi, "\n");
  t = decodeEntities(t.replace(/<[^>]+>/g, ""));
  const out = [];
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.replace(/[ \t]+/g, " ").trim();
    if (line || (out.length && out[out.length - 1])) out.push(line);
  }
  return out.join("\n").trim();
}
function isEmpty(v) {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}
function fieldText(record, field) {
  const v = record[field];
  if (isEmpty(v)) return "";
  if (Array.isArray(v)) {
    return v
      .map((item) => {
        if (item && typeof item === "object") {
          const { title = "", link = "" } = item;
          return title && link ? `${title}: ${link}` : title || link || "";
        }
        return String(item);
      })
      .join("\n");
  }
  if (typeof v === "string") return htmlToText(v);
  return String(v);
}
// ---------------------------------------------------------------------------

function prompt(check, record) {
  const fieldLines = check.fields.map((f) => {
    const text = fieldText(record, f);
    return `${f}:\n${text || "(empty in the register)"}`;
  });
  return [
    "You help an algorithm owner read a public register entry. Use only the text below.",
    `Question (Dutch): ${check.question.nl}`,
    `Question (English): ${check.question.en}`,
    "",
    "Register text (field name, then its text):",
    ...fieldLines,
    "",
    "Answer with JSON only, no other text, with exactly these keys:",
    '- "suggestion": "yes" if the text clearly says which decisions use the outcome; "no" if it clearly does not; otherwise "unclear".',
    '- "quote": one passage copied character for character from the field text that supports your answer, or null.',
    `- "field": the field the quote comes from (one of: ${check.fields.join(", ")}), or null.`,
    `- "note_nl": a note in Dutch, at most ${MAX_NOTE_WORDS} words.`,
    `- "note_en": the same note in English, at most ${MAX_NOTE_WORDS} words.`,
    "Do not judge whether the content is correct or lawful. Do not invent text.",
  ].join("\n");
}

async function chat(apiKey, content, reasoningEffort) {
  const body = {
    model: MODEL,
    messages: [{ role: "user", content }],
    max_tokens: 1500,
    temperature: 0,
    ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
  };
  return fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
}

async function ask(apiKey, content) {
  let res = await chat(apiKey, content, "low");
  // some models reject reasoning_effort (HTTP 400): retry once without it, as the app does
  if (res.status === 400) res = await chat(apiKey, content, null);
  if (!res.ok) throw new Error(`GreenPT HTTP ${res.status}`);
  const json = await res.json();
  return json?.choices?.[0]?.message?.content ?? "";
}

function parseModelJson(raw) {
  const stripped = String(raw).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const v = JSON.parse(stripped);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;

/** Mechanical validation: the quote must be an exact substring of the named field's text. */
function validate(out, check, record) {
  let suggestion = SUGGESTIONS.includes(out.suggestion) ? out.suggestion : "unclear";
  let field = check.fields.includes(out.field) ? out.field : null;
  let quote = typeof out.quote === "string" && out.quote.length > 0 ? out.quote : null;
  const quoteVerified = quote !== null && field !== null && fieldText(record, field).includes(quote);
  if (!quoteVerified) {
    suggestion = "unclear";
    quote = null;
    field = null;
  }
  const noteOk = (s) => typeof s === "string" && s.trim() && wordCount(s) <= MAX_NOTE_WORDS;
  // an unverified answer is not shown, so its note is not kept either
  const note = quoteVerified && noteOk(out.note_nl) && noteOk(out.note_en) ? { nl: out.note_nl.trim(), en: out.note_en.trim() } : null;
  return { suggestion, quote, field, note, quoteVerified };
}

async function main() {
  const apiKey = process.env.GREENPT_API_KEY?.trim();
  if (!apiKey) {
    console.log("SKIP: GREENPT_API_KEY is not set. owner-suggestions.json is left unchanged.");
    return;
  }
  const check = manualCheck();
  const items = [];
  for (const rel of SNAPSHOTS) {
    const { record } = JSON.parse(readFileSync(join(root, rel), "utf8"));
    const raw = await ask(apiKey, prompt(check, record));
    const v = validate(parseModelJson(raw), check, record);
    items.push({ lars: String(record.lars), checkId: check.id, ...v, humanConfirmed: false });
    console.log(`${record.lars} ${check.id}: ${v.suggestion}, quoteVerified=${v.quoteVerified}`);
  }
  const out = { generatedAt: new Date().toISOString(), model: MODEL, endpoint: ENDPOINT, items };
  writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");
  console.log(`wrote ${OUT}`);
}

main().catch((e) => {
  // never print the key; error messages here carry only the HTTP status or a local error
  console.error(`draft-owner-suggestions failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
