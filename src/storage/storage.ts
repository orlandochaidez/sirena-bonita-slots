// localStorage wrapper. Every access is wrapped in try/catch so private mode,
// quota errors or corrupt JSON never break the game.
export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export class MemoryKV implements KV {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

export function defaultKV(): KV {
  try {
    const ls = globalThis.localStorage;
    const probe = '__df_probe__';
    ls.setItem(probe, '1'); ls.removeItem(probe);
    return ls;
  } catch { return new MemoryKV(); }
}

export function loadJSON<T>(kv: KV, key: string): T | null {
  try {
    const raw = kv.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch { return null; }
}

export function saveJSON(kv: KV, key: string, value: unknown): boolean {
  try { kv.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
