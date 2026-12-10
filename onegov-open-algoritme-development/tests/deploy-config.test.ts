import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { describe, expect, it } from "vitest";

/**
 * The Render blueprint (render.yaml) is configuration, and configuration rots.
 * These tests keep it true to the code: the root directory exists and has the
 * scripts the blueprint calls, the health check is a route that exists, the
 * build keeps devDependencies, and no secret value is ever written into the file.
 */

// vitest runs with cwd = the app directory (where package.json lives)
const APP = process.cwd();
const ROOT = path.join(process.cwd(), "..");
const blueprintPath = path.join(ROOT, "render.yaml");

interface EnvVar {
  key?: string;
  value?: unknown;
  sync?: boolean;
}
interface Service {
  type?: string;
  runtime?: string;
  rootDir?: string;
  buildCommand?: string;
  startCommand?: string;
  healthCheckPath?: string;
  branch?: string;
  envVars?: EnvVar[];
}

const read = () => parse(readFileSync(blueprintPath, "utf8")) as { services: Service[] };

describe("render.yaml", () => {
  it("exists at the repository root and describes one Node web service", () => {
    expect(existsSync(blueprintPath)).toBe(true);
    const { services } = read();
    expect(services).toHaveLength(1);
    const [svc] = services;
    expect(svc.type).toBe("web");
    expect(svc.runtime).toBe("node");
    expect(svc.branch).toBe("main");
  });

  it("points at the app directory, and that directory has the scripts it calls", () => {
    const [svc] = read().services;
    expect(svc.rootDir).toBe("onegov-open-algoritme-development");
    expect(existsSync(path.join(APP, "package.json"))).toBe(true);
    const pkg = JSON.parse(readFileSync(path.join(APP, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    };
    expect(svc.buildCommand).toContain("npm run build");
    expect(pkg.scripts.build).toBe("next build");
    expect(svc.startCommand).toBe("npm start");
    expect(pkg.scripts.start).toBe("next start");
  });

  it("keeps devDependencies in the build (NODE_ENV=production would drop them)", () => {
    const [svc] = read().services;
    expect(svc.buildCommand).toContain("npm ci");
    expect(svc.buildCommand).toContain("--include=dev");
    // Setting NODE_ENV in the blueprint would also apply at build time, and
    // `npm ci` then skips the devDependencies that next build needs.
    expect(svc.envVars ?? []).not.toContainEqual(expect.objectContaining({ key: "NODE_ENV" }));
  });

  it("health-checks a route that exists", () => {
    const [svc] = read().services;
    expect(svc.healthCheckPath).toBe("/api/health");
    const route = path.join(APP, "src/app/api/health/route.ts");
    expect(existsSync(route)).toBe(true);
    expect(readFileSync(route, "utf8")).toContain("export async function GET");
  });

  it("takes the two provider keys from the environment, never from the file", () => {
    const [svc] = read().services;
    const vars = svc.envVars ?? [];
    for (const key of ["GREENPT_API_KEY", "OPENROUTER_API_KEY"]) {
      const v = vars.find((x) => x.key === key);
      expect(v, key).toBeTruthy();
      expect(v?.sync, key).toBe(false);
      expect(v?.value, key).toBeUndefined();
    }
  });

  it("contains no secret value: every inline value is a known non-secret one", () => {
    const vars = read().services[0].envVars ?? [];
    const allowed = new Map([
      ["NODE_VERSION", "22"],
      ["BESLUITLENS_TRUST_PROXY", "1"],
    ]);
    for (const v of vars) {
      if (v.value === undefined) continue;
      expect(allowed.get(String(v.key)), `${v.key} must not carry an inline secret`).toBe(v.value);
    }
    const text = readFileSync(blueprintPath, "utf8");
    expect(text).not.toMatch(/Bearer\s+\S/i);
    expect(text).not.toMatch(/sk-[A-Za-z0-9]{6,}/);
  });

  it("pins Node for Next 16 and trusts Render's forwarded header", () => {
    const vars = read().services[0].envVars ?? [];
    expect(vars.find((v) => v.key === "NODE_VERSION")?.value).toBe("22");
    expect(vars.find((v) => v.key === "BESLUITLENS_TRUST_PROXY")?.value).toBe("1");
  });
});

/**
 * The Vercel project points its Root Directory at this app directory, so the
 * config file that Vercel reads is the one *in* the app, not one at the repo
 * root. These assertions keep it aligned with the same code the Render
 * blueprint is tested against.
 */
interface VercelConfig {
  framework?: string;
  installCommand?: string;
  buildCommand?: string;
  regions?: string[];
  functions?: Record<string, { maxDuration?: number }>;
  env?: Record<string, unknown>;
}

const vercelPath = path.join(APP, "vercel.json");
const readVercel = () => JSON.parse(readFileSync(vercelPath, "utf8")) as VercelConfig;

describe("vercel.json", () => {
  it("sits in the app directory (the project's Root Directory), not the repo root", () => {
    expect(existsSync(vercelPath)).toBe(true);
    expect(existsSync(path.join(ROOT, "vercel.json"))).toBe(false);
  });

  it("declares Next.js and runs the scripts package.json actually has", () => {
    const cfg = readVercel();
    expect(cfg.framework).toBe("nextjs");
    const pkg = JSON.parse(readFileSync(path.join(APP, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    expect(pkg.dependencies.next).toBeTruthy();
    expect(cfg.buildCommand).toBe("npm run build");
    expect(pkg.scripts.build).toBe("next build");
    // same lesson as render.yaml: never let an install drop the devDependencies
    // that `next build` needs (typescript, tailwind, postcss, eslint-config-next).
    expect(cfg.installCommand).toContain("npm ci");
    expect(cfg.installCommand).toContain("--include=dev");
  });

  it("only extends timeouts for routes that exist, and only modestly", () => {
    const cfg = readVercel();
    const fns = Object.entries(cfg.functions ?? {});
    expect(fns.length).toBeGreaterThan(0);
    for (const [route, opts] of fns) {
      expect(existsSync(path.join(APP, route)), route).toBe(true);
      expect(Number.isInteger(opts.maxDuration), route).toBe(true);
      expect(opts.maxDuration!, route).toBeLessThanOrEqual(300);
      expect(opts.maxDuration!, route).toBeGreaterThanOrEqual(10);
    }
    // the streaming TTS call is the longest-running request in the app
    expect(fns.map(([r]) => r)).toContain("src/app/api/companion/speech/route.ts");
  });

  it("asks for an EU region rather than the default US one", () => {
    const { regions } = readVercel();
    expect(regions?.length).toBe(1);
    expect(regions).toContain("ams1");
    expect(regions).not.toContain("iad1");
    expect(regions).not.toContain("sfo1");
  });

  it("carries no environment values and no secret", () => {
    const cfg = readVercel();
    expect(cfg.env).toBeUndefined();
    const text = readFileSync(vercelPath, "utf8");
    expect(text).not.toMatch(/sk-[A-Za-z0-9]{6,}/);
    expect(text).not.toMatch(/Bearer\s+\S/i);
    expect(text).not.toMatch(/(GREENPT|OPENROUTER)_API_KEY/);
  });
});
