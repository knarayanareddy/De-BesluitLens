import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

export default defineConfig([
  // Keep the starter on the flat config export that actually runs under the pinned ESLint/Next toolchain.
  ...nextCoreWebVitals,
  // `.d.mts` type declarations for the .mjs CLI scripts carry no runtime code;
  // the core-web-vitals config has no TypeScript parser for that extension, so
  // they are type-checked by `tsc` instead of parsed as JavaScript here.
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "scripts/**/*.d.mts"]),
]);
