import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "@playwright/test";

/**
 * E2E suite against a production build. The browser binary comes from
 * `.e2e-browser.json` (written by `e2e/prepare-browser.mjs`): a sparticuz
 * Chromium in bare containers, otherwise Playwright's own installation.
 *
 * Two modes:
 * - Default (`npm run test:e2e`): KEYLESS. cloud.spec.ts is ignored, no
 *   provider keys exist, and the companion must stay fully curated.
 * - Cloud mode (`npm run test:e2e:cloud`, E2E_CLOUD=1): only cloud.spec.ts
 *   runs, against a server started with dummy provider keys, fake media
 *   devices, and every provider call mocked inside the browser via
 *   page.route — no live service is ever contacted.
 */
const resolvedPath = path.resolve(".e2e-browser.json");
const resolved: { exe?: string; libs?: string } = existsSync(resolvedPath)
  ? (JSON.parse(readFileSync(resolvedPath, "utf8")) as { exe?: string; libs?: string })
  : {};

const cloud = process.env.E2E_CLOUD === "1";
const PORT = Number(process.env.E2E_PORT ?? (cloud ? 3201 : 3199));
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL,
    launchOptions: {
      ...(resolved.exe ? { executablePath: resolved.exe } : {}),
      env: { ...process.env, ...(resolved.libs ? { LD_LIBRARY_PATH: resolved.libs } : {}) },
      ...(cloud
        ? {
            // Fake mic + auto-accept so MediaRecorder works headless.
            args: [
              "--use-fake-device-for-media-stream",
              "--use-fake-ui-for-media-stream",
            ],
          }
        : {}),
    },
  },
  webServer: {
    // The app must build and run without a database (documented guarantee).
    command: `DATABASE_URL= npm run build && DATABASE_URL= npm run start -- -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 240_000,
    // Cloud mode: dummy keys enable the optional flags; all provider calls
    // are mocked in the browser, so these values are never used for real.
    ...(cloud
      ? {
          env: {
            ...process.env,
            GREENPT_API_KEY: process.env.GREENPT_API_KEY || "dummy-greenpt-key",
            OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || "dummy-openrouter-key",
          },
        }
      : {}),
  },
  ...(cloud ? { testMatch: "**/e2e/cloud.spec.ts" } : { testIgnore: "**/e2e/cloud.spec.ts" }),
});
