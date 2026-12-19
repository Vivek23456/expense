/** Reads JSON from localStorage and validates it; anything malformed yields `fallback`. */
export function loadJSON<T>(key: string, parse: (raw: unknown) => T, fallback: T): T {
  try {
    const text = localStorage.getItem(key);
    return text ? parse(JSON.parse(text)) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or disabled (private mode): the app still works, it just won't persist.
  }
}

/** crypto.randomUUID only exists on https/localhost; fall back so LAN/http testing works too. */
export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export const isInt = (v: unknown, min: number, max: number): v is number =>
  Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;
