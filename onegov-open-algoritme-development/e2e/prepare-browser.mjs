#!/usr/bin/env node
/**
 * Resolves a Chromium binary for `npm run test:e2e` and records it in
 * `.e2e-browser.json`, which playwright.config.ts reads synchronously.
 *
 * Resolution order:
 *   1. E2E_CHROMIUM_EXE (+ optional E2E_CHROMIUM_LIBS) — explicit override;
 *   2. @sparticuz/chromium — a self-contained Chromium from npm that works in
 *      bare containers; its bundled Amazon Linux shared libraries are unpacked
 *      once to /tmp (only needed on hosts without nss/nspr installed);
 *   3. neither available → empty config: Playwright uses its own Chromium
 *      (`npx playwright install chromium`).
 *
 * @sparticuz/chromium is intentionally NOT a package.json dependency: it is an
 * environment-specific fallback (install with `npm i --no-save @sparticuz/chromium`).
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createBrotliDecompress } from "node:zlib";

const out = path.resolve(".e2e-browser.json");

function write(cfg) {
  writeFileSync(out, `${JSON.stringify(cfg, null, 2)}\n`);
  console.log(`[e2e-browser] ${JSON.stringify(cfg)}`);
}

if (process.env.E2E_CHROMIUM_EXE) {
  write({ exe: process.env.E2E_CHROMIUM_EXE, libs: process.env.E2E_CHROMIUM_LIBS ?? "" });
  process.exit(0);
}

let sparticuz = null;
try {
  sparticuz = (await import("@sparticuz/chromium")).default;
} catch {
  /* not installed — fall through to Playwright's own browser */
}

if (!sparticuz) {
  write({ exe: "", libs: "" });
  process.exit(0);
}

const exe = await sparticuz.executablePath(); // extracts the binary (idempotent)

// Unpack the bundled shared libraries once — required on hosts without nss/nspr.
const libDir = "/tmp/besluitlens-al2023/lib";
if (!existsSync(path.join(libDir, "libnspr4.so"))) {
  const tarball = path.resolve("node_modules/@sparticuz/chromium/bin/al2023.tar.br");
  const tar = "/tmp/besluitlens-al2023.tar";
  await pipeline(createReadStream(tarball), createBrotliDecompress(), createWriteStream(tar));
  mkdirSync("/tmp/besluitlens-al2023", { recursive: true });
  execFileSync("tar", ["-xf", tar, "-C", "/tmp/besluitlens-al2023"]);
}

write({ exe, libs: libDir });
