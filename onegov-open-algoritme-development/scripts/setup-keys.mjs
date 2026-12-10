#!/usr/bin/env node
/**
 * Guided provisioning of the two optional provider keys.
 *
 *   GREENPT_API_KEY     → resident chatbot ("Vraag het BesluitLens" AI answers)
 *                         and dictation (STT, green-s on GreenPT's EU endpoint)
 *   OPENROUTER_API_KEY  → read-aloud (Fish Audio TTS); dictation (STT) only as
 *                         the fallback when GREENPT_API_KEY is not set
 *
 * Keys are written to .env.local next to the app (gitignored, mode 0600) and
 * are only ever read server-side by the API routes — they never reach the
 * browser. Nothing here prints a key back: the script shows only whether a
 * key is set, its length and its last four characters.
 *
 * Usage
 *   npm run setup:keys                      interactive, masked input
 *   npm run setup:keys -- --status          show what is configured, no prompts
 *   npm run setup:keys -- --greenpt K --openrouter K --yes
 *   npm run setup:keys -- --from-env        copy GREENPT_API_KEY/OPENROUTER_API_KEY
 *                                           from the current environment
 *   npm run setup:keys -- --file .env.production
 *
 * Exit codes: 0 ok · 1 error · 2 usage · 130 cancelled (Ctrl+C).
 */
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const KEY_VARS = [
  {
    name: "GREENPT_API_KEY",
    label: "GreenPT API key",
    purpose: "chatbot (AI answers) and dictation (STT, EU)",
    min: 20,
  },
  {
    name: "OPENROUTER_API_KEY",
    label: "OpenRouter API key",
    purpose: "read-aloud (TTS) via Fish Audio; STT fallback",
    min: 20,
  },
];

const OPTIONAL_VARS = [
  "BESLUITLENS_STT_PROVIDER",
  "BESLUITLENS_GREENPT_STT_MODEL",
  "BESLUITLENS_AI_MODEL",
  "BESLUITLENS_AI_REASONING_EFFORT",
  "BESLUITLENS_GREENPT_BASE_URL",
  "BESLUITLENS_TTS_MODEL",
  "BESLUITLENS_STT_MODEL",
  "BESLUITLENS_TTS_VOICE",
  "BESLUITLENS_AI_ENDPOINT",
  "BESLUITLENS_AI_KEY",
];

const HEADER = [
  "# BesluitLens provider keys — written by `npm run setup:keys`.",
  "# Gitignored. Server-side only: the browser never receives these values.",
];

/* ------------------------------------------------------------------ */
/* pure helpers (unit-tested in tests/setup-keys.test.ts)              */
/* ------------------------------------------------------------------ */

/** Parse `KEY=value` lines, honouring `export `, quotes and comments. */
export function parseEnvFile(text) {
  const out = new Map();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    out.set(m[1], unquote(m[2]));
  }
  return out;
}

function unquote(value) {
  const v = value.trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
    return v.slice(1, -1);
  }
  const hash = v.indexOf(" #");
  return (hash === -1 ? v : v.slice(0, hash)).trim();
}

function encode(value) {
  return /^[A-Za-z0-9._:/+=@-]+$/.test(value) ? value : JSON.stringify(value);
}

/**
 * Return `text` with the given keys set, preserving every other line, its
 * order and its comments. Existing assignments are replaced in place; new
 * ones are appended under a header. Idempotent.
 */
export function upsertKeys(text, updates) {
  const wanted = Object.entries(updates).filter(([, v]) => typeof v === "string" && v.length > 0);
  const pending = new Map(wanted);
  const lines = text.split(/\r?\n/);
  const kept = lines.map((line) => {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line);
    if (!m || !pending.has(m[1])) return line;
    const [name, value] = [m[1], pending.get(m[1])];
    pending.delete(name);
    return `${name}=${encode(value)}`;
  });
  if (pending.size > 0) {
    while (kept.length > 0 && kept[kept.length - 1].trim() === "") kept.pop();
    if (kept.length > 0) kept.push("");
    if (!kept.includes(HEADER[0])) kept.push(...HEADER);
    for (const [name, value] of pending) kept.push(`${name}=${encode(value)}`);
  }
  return `${kept.join("\n").replace(/\n+$/, "")}\n`;
}

/** Why a candidate key is unusable, or null when it looks plausible. */
export function keyProblem(value, min = 20) {
  if (typeof value !== "string") return "not a string";
  const v = value.trim();
  if (v.length === 0) return "empty";
  if (/[\r\n]/.test(value)) return "contains a line break";
  if (/\s/.test(v)) return "contains whitespace";
  if (v.length < min) return `too short (${v.length} characters)`;
  if (v.length > 200) return "suspiciously long";
  return null;
}

/** Secret-free description of a key: length and last four characters only. */
export function maskKey(value) {
  if (!value) return "not set";
  const v = String(value).trim();
  if (v.length < 12) return `set (${v.length} characters)`;
  return `set (${v.length} characters, ends …${v.slice(-4)})`;
}

/**
 * Which speech-to-text path the server picks — mirrors sttProvider() in
 * src/lib/companion/cloud.ts. `get` returns a trimmed value or undefined.
 */
export function sttRouteOf(get) {
  const override = get("BESLUITLENS_STT_PROVIDER")?.toLowerCase();
  const greenpt = Boolean(get("GREENPT_API_KEY"));
  const openrouter = Boolean(get("OPENROUTER_API_KEY"));
  const unavailable = "unavailable (no key for the forced provider)";
  if (override === "greenpt") return greenpt ? "GreenPT green-s (EU, forced)" : unavailable;
  if (override === "openrouter") return openrouter ? "OpenRouter / Fish Audio (not guaranteed EU, forced)" : unavailable;
  if (greenpt) return "GreenPT green-s (EU)";
  if (openrouter) return "OpenRouter / Fish Audio (not guaranteed EU, fallback)";
  return "unavailable (no key)";
}

/** Configured / missing, as booleans only (safe to print or log). */
export function statusOf(envMap) {
  return KEY_VARS.map(({ name, label, purpose }) => ({
    name,
    label,
    purpose,
    configured: Boolean(envMap.get(name)?.trim()),
    masked: maskKey(envMap.get(name)),
  }));
}

/** Write with owner-only permissions (best effort on non-POSIX systems). */
export function writeEnvFile(file, text) {
  writeFileSync(file, text, { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(file, 0o600);
  } catch {
    /* platforms without POSIX modes */
  }
}

/* ------------------------------------------------------------------ */
/* terminal helpers                                                    */
/* ------------------------------------------------------------------ */

// Piping into `head`/`grep -m1` closes stdout early; that is not an error.
process.stdout.on("error", (error) => {
  if (error && error.code === "EPIPE") process.exit(0);
});

const args = process.argv.slice(2);

function flag(name) {
  return args.includes(`--${name}`);
}

function option(name) {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return undefined;
  const next = args[i + 1];
  return next && !next.startsWith("--") ? next : undefined;
}

function say(msg = "") {
  process.stdout.write(`${msg}\n`);
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (a) => {
    rl.close();
    resolve(a.trim());
  }));
}

/** Masked prompt for secrets; falls back to a normal prompt when not a TTY. */
function askSecret(question) {
  if (!process.stdin.isTTY) return ask(question);
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    process.stdout.write(question);
    let buf = "";
    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
    };
    const onData = (chunk) => {
      for (const ch of String(chunk)) {
        if (ch === "\u0003") {
          cleanup();
          process.stdout.write("\n");
          reject(new Error("cancelled"));
          return;
        }
        if (ch === "\r" || ch === "\n") {
          cleanup();
          process.stdout.write("\n");
          resolve(buf.trim());
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          if (buf.length > 0) {
            buf = buf.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (ch < " ") continue;
        buf += ch;
        process.stdout.write("*");
      }
    };
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    stdin.on("data", onData);
  });
}

/* ------------------------------------------------------------------ */
/* main                                                                */
/* ------------------------------------------------------------------ */

function usage() {
  say("Provision the optional BesluitLens provider keys.\n");
  say("  GREENPT_API_KEY     chatbot — AI answers in the resident companion");
  say("  OPENROUTER_API_KEY  read-aloud (TTS); dictation (STT) fallback\n");
  say("Usage");
  say("  npm run setup:keys                              interactive (masked)");
  say("  npm run setup:keys -- --status                  show configuration only");
  say("  npm run setup:keys -- --greenpt K --openrouter K --yes");
  say("  npm run setup:keys -- --from-env                copy from environment");
  say("  npm run setup:keys -- --file .env.production    alternate file\n");
  say("Keys are written to .env.local (gitignored, mode 600) and stay server-side.");
}

async function main() {
  if (flag("help") || flag("h")) {
    usage();
    return 0;
  }

  const file = path.resolve(PROJECT_ROOT, option("file") ?? ".env.local");
  const existingText = existsSync(file) ? readFileSync(file, "utf8") : "";
  const existing = parseEnvFile(existingText);

  const shown = () => {
    const rel = path.relative(PROJECT_ROOT, file);
    return rel && !rel.startsWith("..") ? rel : file;
  };

  const printStatus = () => {
    say(`\nConfiguration for ${shown()}`);
    for (const base of statusOf(existing)) {
      // A real environment value (Vercel, CI, shell) wins over the file, so
      // report what the server would actually use.
      const fromEnv = process.env[base.name]?.trim();
      const row = fromEnv
        ? { ...base, configured: true, masked: `${maskKey(fromEnv)} (from environment)` }
        : base;
      say(`  ${row.configured ? "●" : "○"} ${row.name.padEnd(19)} ${row.masked.padEnd(34)} ${row.purpose}`);
    }
    const route = sttRouteOf((n) => process.env[n]?.trim() || existing.get(n)?.trim());
    say(`  · dictation (STT) → ${route}`);
    const optional = OPTIONAL_VARS.filter((n) => existing.has(n));
    if (optional.length > 0) say(`  · optional overrides set: ${optional.join(", ")}`);
    say("  (values are never printed; only whether a key is set)");
  };

  if (flag("status")) {
    printStatus();
    if (!existing.get("GREENPT_API_KEY")?.trim() && !existing.get("OPENROUTER_API_KEY")?.trim()) {
      say("\nNothing configured yet — the app runs with curated answers only.");
      say("Run `npm run setup:keys` to add keys.");
    }
    return 0;
  }

  say("BesluitLens — provider keys");
  say("GreenPT powers the optional chatbot and EU dictation; OpenRouter powers read-aloud (and dictation only without a GreenPT key).");
  say("Both are optional: without them the curated answers remain the default.");
  printStatus();

  const fromEnv = flag("from-env");
  const updates = {};
  const skipped = [];

  if (fromEnv) {
    for (const { name } of KEY_VARS) {
      const value = process.env[name]?.trim();
      if (value) updates[name] = value;
      else skipped.push(name);
    }
    if (Object.keys(updates).length === 0) {
      say("\nNo GREENPT_API_KEY / OPENROUTER_API_KEY found in this environment.");
      return 1;
    }
  } else {
    const flagValues = {
      GREENPT_API_KEY: option("greenpt"),
      OPENROUTER_API_KEY: option("openrouter"),
    };
    for (const { name, label, purpose, min } of KEY_VARS) {
      const current = existing.get(name)?.trim();
      const provided = flagValues[name];
      if (provided !== undefined) {
        const problem = keyProblem(provided, min);
        if (problem) {
          say(`\n${name}: ${problem}. Nothing was written.`);
          return 1;
        }
        updates[name] = provided.trim();
        continue;
      }
      if (!process.stdin.isTTY && !flag("yes")) {
        skipped.push(name);
        continue;
      }
      say("");
      say(`${label} — ${purpose}`);
      if (current) say(`  currently ${maskKey(current)}; press Enter to keep it.`);
      const answer = await askSecret(`  Paste ${name} (input hidden, Enter to skip): `);
      if (!answer) {
        skipped.push(name);
        continue;
      }
      const problem = keyProblem(answer, min);
      if (problem) {
        say(`  ${problem}. Nothing was written — run the command again.`);
        return 1;
      }
      updates[name] = answer;
    }
  }

  if (Object.keys(updates).length === 0) {
    say("\nNothing to write; the configuration is unchanged.");
    if (skipped.length > 0) say(`Skipped: ${skipped.join(", ")}`);
    return 0;
  }

  if (!flag("yes")) {
    say("");
    for (const [name, value] of Object.entries(updates)) say(`  will write ${name} = ${maskKey(value)}`);
    const answer = await ask(`Write to ${path.basename(file)}? [Y/n] `);
    if (answer && !/^y(es)?$/i.test(answer)) {
      say("Nothing written.");
      return 1;
    }
  }

  const next = upsertKeys(existingText, updates);
  writeEnvFile(file, next);
  say(`\nWrote ${Object.keys(updates).join(", ")} to ${shown()} (mode 600, gitignored).`);
  for (const [name, value] of Object.entries(updates)) say(`  ${name} = ${maskKey(value)}`);
  if (skipped.length > 0) say(`Skipped: ${skipped.join(", ")}`);

  say("\nNext steps");
  say("  npm run dev            → reload http://localhost:3000, switch AI on in the companion");
  say("  npm run build && npm run start   → production build with the same keys");
  say("  npm run setup:keys -- --status   → confirm later");
  say("Vercel: set the same two names under Project → Settings → Environment Variables.");
  say("The keys are read server-side only; the browser never receives them.");
  return 0;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  try {
    process.exitCode = await main();
  } catch (error) {
    if (error instanceof Error && error.message === "cancelled") {
      say("Cancelled — nothing was written.");
      process.exitCode = 130;
    } else {
      say(`Error: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
}
