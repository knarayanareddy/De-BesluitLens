import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  KEY_VARS,
  keyProblem,
  maskKey,
  parseEnvFile,
  statusOf,
  sttRouteOf,
  upsertKeys,
  writeEnvFile,
} from "../scripts/setup-keys.mjs";

/**
 * The key-provisioning script is the only place that writes provider secrets.
 * These tests pin the properties that matter: it never mangles unrelated
 * configuration, it is idempotent, it refuses implausible keys, and nothing it
 * prints (status, mask) can reveal a key.
 */

const GREENPT = "gp-" + "a".repeat(40) + "1234";
const OPENROUTER = "sk-or-v1-" + "b".repeat(40) + "9876";

describe("setup:keys — env file parsing", () => {
  it("reads plain, exported and quoted assignments, ignoring comments and blanks", () => {
    const parsed = parseEnvFile(
      [
        "# a comment",
        "",
        "GREENPT_API_KEY=plain-value",
        "export OPENROUTER_API_KEY='single-quoted'",
        'BESLUITLENS_AI_MODEL="double-quoted"',
        "EMPTY=",
        "not an assignment",
      ].join("\n"),
    );
    expect(parsed.get("GREENPT_API_KEY")).toBe("plain-value");
    expect(parsed.get("OPENROUTER_API_KEY")).toBe("single-quoted");
    expect(parsed.get("BESLUITLENS_AI_MODEL")).toBe("double-quoted");
    expect(parsed.get("EMPTY")).toBe("");
    expect(parsed.size).toBe(4);
  });
});

describe("setup:keys — writing keys", () => {
  it("appends missing keys under a header and keeps the file usable", () => {
    const text = upsertKeys("", { GREENPT_API_KEY: GREENPT, OPENROUTER_API_KEY: OPENROUTER });
    expect(text).toContain(`GREENPT_API_KEY=${GREENPT}`);
    expect(text).toContain(`OPENROUTER_API_KEY=${OPENROUTER}`);
    expect(text.endsWith("\n")).toBe(true);
    const reparsed = parseEnvFile(text);
    expect(reparsed.get("GREENPT_API_KEY")).toBe(GREENPT);
    expect(reparsed.get("OPENROUTER_API_KEY")).toBe(OPENROUTER);
  });

  it("replaces existing values in place and leaves every other line untouched", () => {
    const before = [
      "# my notes",
      "BESLUITLENS_AI_MODEL=glm-5.3",
      "GREENPT_API_KEY=old-greenpt",
      "",
      "# trailing comment",
      "OTHER_SETTING=keep-me",
      "",
    ].join("\n");
    const after = upsertKeys(before, { GREENPT_API_KEY: GREENPT, OPENROUTER_API_KEY: OPENROUTER });
    const lines = after.split("\n");
    expect(lines[0]).toBe("# my notes");
    expect(lines[1]).toBe("BESLUITLENS_AI_MODEL=glm-5.3");
    expect(lines[2]).toBe(`GREENPT_API_KEY=${GREENPT}`);
    expect(lines).toContain("# trailing comment");
    expect(lines).toContain("OTHER_SETTING=keep-me");
    expect(lines.filter((l) => l.startsWith("GREENPT_API_KEY="))).toHaveLength(1);
    expect(after).toContain(`OPENROUTER_API_KEY=${OPENROUTER}`);
  });

  it("is idempotent — writing the same keys twice changes nothing", () => {
    const once = upsertKeys("BESLUITLENS_AI_MODEL=glm-5.3\n", {
      GREENPT_API_KEY: GREENPT,
      OPENROUTER_API_KEY: OPENROUTER,
    });
    const twice = upsertKeys(once, { GREENPT_API_KEY: GREENPT, OPENROUTER_API_KEY: OPENROUTER });
    expect(twice).toBe(once);
    expect(once.match(/^# BesluitLens provider keys/mg)).toHaveLength(1);
  });

  it("ignores empty updates instead of writing blank assignments", () => {
    const text = upsertKeys("EXISTING=1\n", { GREENPT_API_KEY: "", OPENROUTER_API_KEY: OPENROUTER });
    expect(text).not.toContain("GREENPT_API_KEY=");
    expect(text).toContain(`OPENROUTER_API_KEY=${OPENROUTER}`);
  });

  it("writes the file owner-only (0600) with the exact content", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "bl-keys-"));
    const file = path.join(dir, ".env.local");
    const text = upsertKeys("", { GREENPT_API_KEY: GREENPT });
    writeEnvFile(file, text);
    expect(readFileSync(file, "utf8")).toBe(text);
    if (process.platform !== "win32") {
      expect(statSync(file).mode & 0o777).toBe(0o600);
    }
  });
});

describe("setup:keys — validation and secrecy", () => {
  it("accepts well-formed keys and rejects blanks, whitespace, breaks and stubs", () => {
    expect(keyProblem(GREENPT, 20)).toBeNull();
    expect(keyProblem(` ${GREENPT} `, 20)).toBeNull();
    expect(keyProblem("", 20)).toMatch(/empty/);
    expect(keyProblem("short", 20)).toMatch(/too short/);
    expect(keyProblem("has inner space abcdefghijklmnop", 20)).toMatch(/whitespace/);
    expect(keyProblem(`${"a".repeat(25)}\n${"b".repeat(25)}`, 20)).toMatch(/line break/);
    expect(keyProblem("x".repeat(201), 20)).toMatch(/long/);
  });

  it("never reveals a key in its mask or status output", () => {
    const mask = maskKey(GREENPT);
    expect(mask).toContain("ends …1234");
    expect(mask).toContain(`${GREENPT.length} characters`);
    expect(mask).not.toContain(GREENPT);
    expect(maskKey("tiny")).toBe("set (4 characters)");
    expect(maskKey(undefined)).toBe("not set");

    const env = new Map([
      ["GREENPT_API_KEY", GREENPT],
      ["OPENROUTER_API_KEY", OPENROUTER],
    ]);
    const status = statusOf(env);
    const printed = JSON.stringify(status);
    expect(status.map((s) => s.configured)).toEqual([true, true]);
    expect(status.map((s) => s.name)).toEqual(["GREENPT_API_KEY", "OPENROUTER_API_KEY"]);
    expect(printed).not.toContain(GREENPT);
    expect(printed).not.toContain(OPENROUTER);
    // only the documented two provider variables are provisioned here
    expect(KEY_VARS).toHaveLength(2);
  });

  it("reports both providers as missing for an empty environment", () => {
    const status = statusOf(new Map());
    expect(status.every((s) => s.configured === false)).toBe(true);
    expect(status.every((s) => s.masked === "not set")).toBe(true);
  });
});

describe("sttRouteOf (dictation routing shown by --status)", () => {
  const route = (env: Record<string, string>) => sttRouteOf((n) => env[n]);
  it("prefers GreenPT, falls back to OpenRouter, and honours the override", () => {
    expect(route({})).toMatch(/unavailable/);
    expect(route({ GREENPT_API_KEY: "g" })).toMatch(/GreenPT green-s \(EU\)/);
    expect(route({ OPENROUTER_API_KEY: "o" })).toMatch(/OpenRouter/);
    expect(route({ GREENPT_API_KEY: "g", OPENROUTER_API_KEY: "o" })).toMatch(/GreenPT/);
    expect(route({ GREENPT_API_KEY: "g", OPENROUTER_API_KEY: "o", BESLUITLENS_STT_PROVIDER: "openrouter" })).toMatch(/OpenRouter.*forced/);
    expect(route({ OPENROUTER_API_KEY: "o", BESLUITLENS_STT_PROVIDER: "greenpt" })).toMatch(/unavailable/);
  });
});
