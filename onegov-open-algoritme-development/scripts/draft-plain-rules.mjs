#!/usr/bin/env node
/**
 * Build-time, offline drafting of plain-language versions of the RvIG rule labels for the
 * curated gezag cases. Output: src/data/generated/plain-rules.json.
 *
 * These drafts are AI-written simplifications. They are NOT the rule text, they are never
 * shown instead of the verbatim rule, and every item carries humanReviewed:false.
 *
 * Usage (never echo the key):
 *   set -a; . ./.env.local; set +a; node scripts/draft-plain-rules.mjs
 * Without GREENPT_API_KEY the script prints SKIP and exits 0 without touching the output.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIBRARY = path.join(ROOT, "src/data/generated/scenario-library.json");
const CONTENT = path.join(ROOT, "src/lib/evidence/content.ts");
const OUT = path.join(ROOT, "src/data/generated/plain-rules.json");

export const MODEL = "glm-5.3";
export const ENDPOINT = "https://api.greenpt.ai/v1/chat/completions";
export const MAX_WORDS = 35;
export const FORBIDDEN = ["u heeft recht", "you are entitled", "moet u", "you must", "advies"];

export const SYSTEM_PROMPT = [
  "You rewrite one Dutch rule label from a public government specification about gezag (parental authority) into plain Dutch at B1 level.",
  "Rules:",
  "- Plain Dutch, B1 level, at most 30 words.",
  "- Keep every condition of the source. Add nothing: no new facts, numbers, conditions, consequences or examples.",
  "- Give no advice. Do not address the reader with 'u moet', 'u heeft recht' or similar.",
  "- Draw no legal conclusions and do not say what anyone is entitled to.",
  "- Also give a short English gloss with the same meaning.",
  'Output only a JSON object with exactly the keys "nl" and "en", for example {"nl":"…","en":"…"}. No other text.',
].join("\n");

export const sha256Hex = (text) => createHash("sha256").update(text, "utf8").digest("hex");

const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const numbersIn = (s) => new Set(s.match(/\d+/g) ?? []);

/**
 * Offline checks on one draft. Returns { ok, checks, problems }.
 * Used both when drafting and by the test suite, so the committed file is re-checked.
 */
export function checkDraft(sourceText, draft) {
  const problems = [];
  const checks = { jsonParses: false, nlWords: 0, enWords: 0, maxWords: false, numbersFromSource: false, forbiddenPhrases: false };
  if (!draft || typeof draft.nl !== "string" || typeof draft.en !== "string") {
    problems.push("draft must have string nl and en");
    return { ok: false, checks, problems };
  }
  checks.jsonParses = true;
  checks.nlWords = wordCount(draft.nl);
  checks.enWords = wordCount(draft.en);
  checks.maxWords = checks.nlWords > 0 && checks.enWords > 0 && checks.nlWords <= MAX_WORDS && checks.enWords <= MAX_WORDS;
  if (!checks.maxWords) problems.push(`word count out of range (nl ${checks.nlWords}, en ${checks.enWords}, max ${MAX_WORDS})`);
  const sourceNumbers = numbersIn(sourceText);
  const invented = [...new Set([...numbersIn(draft.nl), ...numbersIn(draft.en)])].filter((n) => !sourceNumbers.has(n));
  checks.numbersFromSource = invented.length === 0;
  if (!checks.numbersFromSource) problems.push(`numbers not in source: ${invented.join(", ")}`);
  const haystack = `${draft.nl}\n${draft.en}`.toLowerCase();
  const hit = FORBIDDEN.filter((p) => haystack.includes(p));
  checks.forbiddenPhrases = hit.length === 0;
  if (!checks.forbiddenPhrases) problems.push(`forbidden phrase(s): ${hit.join(", ")}`);
  return { ok: problems.length === 0, checks, problems };
}

/** Curated scenario ids, read from the CURATED block in content.ts (no TS import needed). */
export function curatedScenarioIds(contentSource) {
  const block = contentSource.slice(contentSource.indexOf("export const CURATED"), contentSource.indexOf("export const DEFAULT_SLUG"));
  return [...block.matchAll(/scenarioId:\s*"([^"]+)"/g)].map((m) => m[1]);
}

/** Parse the model reply: the content must be the bare JSON object (fenced JSON is tolerated). */
export function parseDraft(content) {
  if (typeof content !== "string") return null;
  const stripped = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(stripped);
  } catch {
    return null;
  }
}

async function callGreenpt(apiKey, sourceText) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Rule label: ${sourceText}` },
      ],
      reasoning_effort: "low",
      temperature: 0,
      max_tokens: 400,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GreenPT HTTP ${res.status}`);
  const body = await res.json();
  return body?.choices?.[0]?.message?.content ?? null;
}

async function main() {
  const apiKey = process.env.GREENPT_API_KEY?.trim();
  if (!apiKey) {
    console.log("SKIP: GREENPT_API_KEY is not set; src/data/generated/plain-rules.json was not changed.");
    return 0;
  }
  const library = JSON.parse(readFileSync(LIBRARY, "utf8"));
  const byId = new Map(library.scenarios.map((s) => [s.id, s]));
  const ids = curatedScenarioIds(readFileSync(CONTENT, "utf8"));

  const seen = new Map();
  for (const id of ids) {
    const rule = byId.get(id)?.rule;
    if (!rule) throw new Error(`curated scenario has no rule text: ${id}`);
    if (!seen.has(rule)) seen.set(rule, id);
  }

  const items = [];
  let failures = 0;
  for (const sourceText of seen.keys()) {
    let draft = null;
    let result = null;
    try {
      draft = parseDraft(await callGreenpt(apiKey, sourceText));
      result = checkDraft(sourceText, draft);
    } catch (err) {
      result = { ok: false, checks: {}, problems: [err instanceof Error ? err.message : "request failed"] };
    }
    if (!result.ok) {
      failures += 1;
      console.error(`FAILED (not written): ${sourceText.slice(0, 60)}… — ${result.problems.join("; ")}`);
      continue;
    }
    items.push({
      ruleSha256: sha256Hex(sourceText),
      sourceText,
      nl: draft.nl.trim(),
      en: draft.en.trim(),
      checks: result.checks,
      humanReviewed: false,
    });
  }

  const out = {
    generatedAt: new Date().toISOString(),
    model: MODEL,
    endpoint: "api.greenpt.ai (EU)",
    promptSha256: sha256Hex(SYSTEM_PROMPT),
    items,
  };
  writeFileSync(OUT, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`wrote ${items.length} item(s) to ${path.relative(ROOT, OUT)}; ${failures} failed validation`);
  return failures === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then((code) => process.exit(code));
}
