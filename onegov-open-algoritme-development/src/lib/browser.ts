"use client";

export function downloadText(filename: string, text: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const PREFIX = "besluitlens:";
export function loadLocal<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
export function saveLocal(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function removeLocal(key: string) {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}

/** Every `besluitlens:*` key currently stored — the complete local footprint (P2-11). */
export function localKeys(): string[] {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    return keys;
  } catch {
    return [];
  }
}

export function countLocal(): number {
  return localKeys().length;
}

export function hasLocalData(): boolean {
  return countLocal() > 0;
}

/**
 * Whether localStorage accepts writes right now (blocked by site settings or
 * full quota). Probes on every call so callers notice state changes; cheap
 * enough for input handlers. Server render assumes availability — callers
 * should gate on hydration.
 */
export function storageAvailable(): boolean {
  try {
    const probe = `${PREFIX}__probe`;
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** Erase every key this app stores on this device. Returns how many were removed. */
export function clearAllLocal(): number {
  try {
    const keys = localKeys();
    for (const k of keys) window.localStorage.removeItem(k);
    return keys.length;
  } catch {
    return 0;
  }
}
