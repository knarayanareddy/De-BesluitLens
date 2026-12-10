/**
 * Types for the key-provisioning script (scripts/setup-keys.mjs), so the unit
 * tests exercise the same pure helpers the CLI uses instead of a copy.
 */
export interface KeyVar {
  name: string;
  label: string;
  purpose: string;
  min: number;
}

export interface KeyStatus {
  name: string;
  label: string;
  purpose: string;
  configured: boolean;
  masked: string;
}

export const KEY_VARS: KeyVar[];

export function parseEnvFile(text: string): Map<string, string>;

export function upsertKeys(text: string, updates: Record<string, string>): string;

export function keyProblem(value: unknown, min?: number): string | null;

export function maskKey(value: string | undefined | null): string;

export function statusOf(envMap: Map<string, string>): KeyStatus[];

export function sttRouteOf(get: (name: string) => string | undefined): string;

export function writeEnvFile(file: string, text: string): void;
