export interface Person {
  id: string;
  name: string;
}

export const MAX_NAME_LENGTH = 40;

/** Returns an error message, or null when the person name is acceptable. */
export function validatePersonName(name: string, people: readonly Person[]): string | null {
  const n = name.trim();
  if (n === "") return "Enter a name";
  if (n.length > MAX_NAME_LENGTH) return `Keep it under ${MAX_NAME_LENGTH} characters`;
  if (people.some((p) => p.name.toLowerCase() === n.toLowerCase())) return `${n} is already added`;
  return null;
}

/** Drops unknown ids; an empty list means "everyone", so a full selection collapses to []. */
export function normaliseSharers(ids: readonly string[], people: readonly Person[]): string[] {
  const valid = ids.filter((id, i) => ids.indexOf(id) === i && people.some((p) => p.id === id));
  return valid.length === people.length ? [] : valid;
}

/** Toggles one person in a "shared by" list. Returns null if that would leave nobody. */
export function toggleSharer(ids: readonly string[], personId: string, people: readonly Person[]): string[] | null {
  const current = ids.length === 0 ? people.map((p) => p.id) : [...ids];
  const next = current.includes(personId) ? current.filter((id) => id !== personId) : [...current, personId];
  if (next.length === 0) return null;
  return normaliseSharers(next, people);
}

export function isPerson(v: unknown): v is Person {
  return typeof v === "object" && v !== null && typeof (v as Person).id === "string" && typeof (v as Person).name === "string";
}
