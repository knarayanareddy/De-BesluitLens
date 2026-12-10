#!/usr/bin/env node
/**
 * Register drift check (manual, not in CI).
 *
 * For each stored register snapshot: fetch its `source` URL from the public
 * Algoritmeregister API, hash the response the same way the tests hash the stored
 * record (sha256 of JSON.stringify(record), compact, API key order), and compare
 * with the stored sha256. On drift, list the top-level fields that differ.
 *
 * Exit codes: 0 = all MATCH (or SKIP on network failure), 1 = DRIFT or a stored
 * snapshot whose own hash does not match its record. A SKIP never fails the run.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const GENERATED = join(here, "..", "src", "data", "generated");
const FILES = ["register-snapshot.json", "register-snapshot-zorgtoeslag.json"];
const TIMEOUT_MS = 15000;

const sha256 = (value) => createHash("sha256").update(JSON.stringify(value), "utf8").digest("hex");

function diffTopLevel(stored, fresh) {
  const keys = [...new Set([...Object.keys(stored), ...Object.keys(fresh)])];
  return keys.filter((k) => JSON.stringify(stored[k]) !== JSON.stringify(fresh[k]));
}

async function checkFile(name) {
  const snap = JSON.parse(readFileSync(join(GENERATED, name), "utf8"));
  const label = `${name} (${snap.source})`;

  if (sha256(snap.record) !== snap.sha256) {
    return { name, status: "DRIFT", reason: "stored sha256 does not match the stored record (local file altered)" };
  }

  let fresh;
  try {
    const res = await fetch(snap.source, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { name, status: "SKIP", reason: `HTTP ${res.status} from ${snap.source}` };
    fresh = await res.json();
  } catch (err) {
    return { name, status: "SKIP", reason: `network: ${err?.cause?.code ?? err?.cause?.message ?? err?.message ?? "unknown error"}` };
  }

  const freshHash = sha256(fresh);
  if (freshHash === snap.sha256) return { name, status: "MATCH", label, hash: freshHash };

  const fields = diffTopLevel(snap.record, fresh);
  return {
    name,
    status: "DRIFT",
    label,
    stored: snap.sha256,
    hash: freshHash,
    fields: fields.length ? fields : ["(no top-level field differs: key order or serialization only)"],
  };
}

let failed = false;
for (const name of FILES) {
  const r = await checkFile(name);
  if (r.status === "MATCH") {
    console.log(`MATCH  ${r.label}  sha256=${r.hash}`);
  } else if (r.status === "DRIFT") {
    failed = true;
    if (r.fields) {
      console.log(`DRIFT  ${r.label}`);
      console.log(`       stored sha256=${r.stored}`);
      console.log(`       fresh  sha256=${r.hash}`);
      console.log(`       differing top-level fields: ${r.fields.join(", ")}`);
    } else {
      console.log(`DRIFT  ${name}: ${r.reason}`);
    }
  } else {
    console.log(`SKIP   ${name}: ${r.reason}`);
  }
}
process.exit(failed ? 1 : 0);
