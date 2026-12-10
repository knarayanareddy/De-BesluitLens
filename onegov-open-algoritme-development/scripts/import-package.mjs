#!/usr/bin/env node
/**
 * Import an exported review package (a .zip) into the repository as a folder.
 *
 *   npm run import:package -- <path-to.zip> [--dest docs/review-package] [--dry-run]
 *
 * Why a script instead of "unzip": the archive arrives from outside the repo,
 * so it is untrusted input. This refuses anything that could reach outside the
 * destination (absolute paths, `..`, symlinks), skips the junk that macOS
 * exports add (`__MACOSX/`, `.DS_Store`), lists exactly what will land, and
 * writes a manifest with the archive's SHA-256 so the imported folder can be
 * traced back to the file it came from.
 *
 * It does not guess organisation: the archive's own top-level folder (if all
 * entries share one) is stripped, so `BesluitLens-review-package/01-...` becomes
 * `<dest>/01-...` rather than `<dest>/BesluitLens-review-package/01-...`.
 *
 * Exit codes: 0 ok · 1 error · 2 usage · 3 refused (unsafe, empty or unreadable).
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

export const DEFAULT_DEST = "docs/review-package";
const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i;
const MANIFEST = "MANIFEST.md";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const positional = args.filter((a, i) => !a.startsWith("--") && !(i > 0 && args[i - 1].startsWith("--")));
const zipPath = positional[0];
const dest = value("--dest", DEFAULT_DEST);
const dryRun = flag("--dry-run");

function fail(code, message) {
  console.error(`error: ${message}`);
  process.exit(code);
}

if (!zipPath) {
  fail(2, "usage: npm run import:package -- <path-to.zip> [--dest docs/review-package] [--dry-run]");
}
if (!existsSync(zipPath)) fail(1, `no such file: ${zipPath}`);

const bytes = readFileSync(zipPath);
const sha256 = createHash("sha256").update(bytes).digest("hex");

/** Entry names as the archive reports them; [] when it cannot be read. */
function listEntries() {
  let out;
  try {
    out = execFileSync("unzip", ["-Z1", zipPath], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return [];
  }
  return out
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Long listing, to spot symlinks. */
function longListing() {
  let out;
  try {
    out = execFileSync("unzip", ["-l", zipPath], {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return [];
  }
  return out
    .split("\n")
    .filter((l) => /^\s*\d+\s+/.test(l))
    .map((l) => {
      const cols = l.trim().split(/\s+/);
      return { perms: cols[cols.length - 3], size: Number(cols[0]), name: cols.slice(cols.length - 1).join(" ") };
    });
}

const all = listEntries();
if (all.length === 0) fail(3, "the archive is empty or cannot be read as a zip");

// --- safety ---------------------------------------------------------------
const unsafe = all.filter((name) => {
  const normalized = name.replace(/\\/g, "/");
  return (
    normalized.startsWith("/") ||
    /^[A-Za-z]:/.test(normalized) ||
    normalized.split("/").includes("..") ||
    JUNK.test(normalized)
  );
});
// junk is skipped; anything that would escape the destination is refused
const escapes = unsafe.filter((n) => !JUNK.test(n));
if (escapes.length) {
  fail(
    3,
    `refusing to unpack: ${escapes.length} entry/entries would escape the destination:\n  ${escapes
      .slice(0, 5)
      .join("\n  ")}`,
  );
}

const symlinks = longListing().filter((e) => e.perms.startsWith("l"));
if (symlinks.length) {
  fail(3, `refusing to unpack: ${symlinks.length} symlink(s) in the archive (${symlinks[0].name})`);
}

const keep = all.filter((n) => !JUNK.test(n) && !n.endsWith("/"));
if (keep.length === 0) fail(3, "the archive contains no unpackable files");

// --- strip a single shared top-level folder -------------------------------
const tops = new Set(keep.map((n) => n.split("/")[0]));
const strip = tops.size === 1 && keep.every((n) => n.includes("/")) ? `${[...tops][0]}/` : "";
const relative = keep.map((n) => (strip && n.startsWith(strip) ? n.slice(strip.length) : n));

// refuse collisions after stripping (e.g. a/ x.txt and b/ x.txt)
const seen = new Set();
const collisions = relative.filter((r) => (seen.has(r) ? true : (seen.add(r), false)));
if (collisions.length) fail(3, `refusing to unpack: entries collide after stripping "${strip}": ${collisions[0]}`);

// --- report ---------------------------------------------------------------
const listed = longListing().filter((e) => !JUNK.test(e.name) && !e.name.endsWith("/"));
const total = listed.reduce((s, e) => s + e.size, 0);
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

console.log(`archive : ${zipPath}`);
console.log(`sha256  : ${sha256}`);
console.log(`entries : ${keep.length} file(s), ${mb(total)} unpacked${strip ? ` (stripping "${strip}")` : ""}`);
console.log(`dest    : ${dest}${existsSync(dest) ? " (exists — files will be merged)" : ""}`);

const exts = {};
for (const r of relative) {
  const ext = path.extname(r).toLowerCase() || "(none)";
  exts[ext] = (exts[ext] ?? 0) + 1;
}
console.log(
  `types   : ${Object.entries(exts)
    .sort((a, b) => b[1] - a[1])
    .map(([e, n]) => `${e} ${n}`)
    .join(" · ")}`,
);

const big = listed.filter((e) => e.size > 5 * 1024 * 1024);
if (big.length) console.log(`warning : ${big.length} file(s) over 5 MB — consider whether they belong in Git`);

if (dryRun) {
  console.log(`\n--dry-run: nothing written. ${relative.length} file(s) would be created under ${dest}/`);
  process.exit(0);
}

// --- unpack ---------------------------------------------------------------
const staging = path.join("node_modules", ".import-staging");
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });
execFileSync("unzip", ["-qq", "-o", zipPath, "-d", staging], { stdio: "inherit" });

mkdirSync(dest, { recursive: true });

// Copy exactly the entries that survived the checks — never the whole staging
// tree, which still contains the junk entries that were skipped.
let written = 0;
for (const rel of relative) {
  const src = path.join(staging, strip + rel);
  const dst = path.join(dest, rel);
  if (!existsSync(src)) fail(1, `expected ${rel} in the archive listing, but it was not unpacked`);
  mkdirSync(path.dirname(dst), { recursive: true });
  writeFileSync(dst, readFileSync(src));
  written += 1;
}
rmSync(staging, { recursive: true, force: true });

// --- manifest -------------------------------------------------------------
const manifestPath = path.join(dest, MANIFEST);
const previous = existsSync(manifestPath) ? readFileSync(manifestPath, "utf8") : "";
if (previous && !previous.includes(sha256)) {
  console.log(`warning : ${dest}/${MANIFEST} describes a different archive; it is being replaced`);
}
writeFileSync(
  manifestPath,
  [
    "# Imported review package",
    "",
    "This folder is an import of an archive supplied from outside the repository.",
    "It is not generated by the build and nothing in the application reads it.",
    "",
    `- source archive: \`${path.basename(zipPath)}\``,
    `- sha256: \`${sha256}\``,
    `- imported files: ${written}`,
    `- unpacked size: ${mb(total)}`,
    `- import command: \`npm run import:package -- <archive> --dest ${dest}\``,
    "",
    "macOS export junk (`__MACOSX/`, `.DS_Store`) is skipped. The archive itself is",
    "not committed; this manifest is what ties the folder to the file it came from.",
    "",
  ].join("\n"),
);

const files = (function count(dir) {
  return readdirSync(dir, { withFileTypes: true }).reduce(
    (n, e) => n + (e.isDirectory() ? count(path.join(dir, e.name)) : 1),
    0,
  );
})(dest);

console.log(`\nimported ${written} file(s) into ${dest} (${files} including manifest)`);
console.log(`next: git add ${dest} && git status --short ${dest}`);
