/**
 * The four ways to split one expense. All results are integer paise that add up
 * EXACTLY to the expense amount.
 *
 *  equal   → among a set of people (empty = everyone)
 *  exact   → values are paise per person and must add up to the amount
 *  percent → values are basis points (1% = 100) and must add up to 10 000
 *  shares  → values are whole-number weights, e.g. 2 : 1 : 1
 */
import { formatMoney } from "../../../lib/money";
import type { Person } from "../../../lib/people";
import { resolveSharers, splitByWeights, splitEvenly } from "../../../lib/settle";

export type SplitMode = "equal" | "exact" | "percent" | "shares";
export type WeightedMode = Exclude<SplitMode, "equal">;

export type Split =
  | { mode: "equal"; among: string[] }
  | { mode: WeightedMode; values: Record<string, number> };

export const SPLIT_MODES: readonly { id: SplitMode; label: string; hint: string }[] = [
  { id: "equal", label: "Equally", hint: "Everyone chosen pays the same" },
  { id: "exact", label: "Exact ₹", hint: "Type how much each person owes" },
  { id: "percent", label: "Percent", hint: "Give each person a % of the total" },
  { id: "shares", label: "Shares", hint: "e.g. a couple counts as 2 shares" },
];

export const FULL_PERCENT = 10_000; // basis points
export const MAX_SHARES = 100;

/** Returns a user-facing problem with the split, or null when it is valid for `amount`. */
export function validateSplit(amount: number, split: Split, people: readonly Person[]): string | null {
  if (people.length === 0) return "Add people first";
  if (split.mode === "equal") return resolveSharers(split.among, people).length > 0 ? null : "Pick at least one person";

  const entries = Object.entries(split.values);
  for (const [id, v] of entries) {
    if (!people.some((p) => p.id === id)) return "Split includes someone who isn't in the group";
    if (!Number.isSafeInteger(v) || v < 0) return "Amounts must be positive numbers";
  }
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (total === 0) return "Give at least one person a part of it";

  switch (split.mode) {
    case "exact":
      if (total < amount) return `${formatMoney(amount - total)} still to assign`;
      if (total > amount) return `${formatMoney(total - amount)} more than the total`;
      return null;
    case "percent":
      if (total !== FULL_PERCENT) return `Percentages add up to ${formatPercent(total)}%, need 100%`;
      return null;
    case "shares":
      return entries.some(([, v]) => v > MAX_SHARES) ? `Use at most ${MAX_SHARES} shares per person` : null;
  }
}

/**
 * Each person's part of the expense, in people-list order (only people with a part).
 * `offset` rotates who gets leftover paise so it evens out across expenses.
 * Call only after validateSplit returned null.
 */
export function computeParts(amount: number, split: Split, people: readonly Person[], offset = 0): Map<string, number> {
  if (split.mode === "equal") {
    const sharers = resolveSharers(split.among, people);
    const parts = splitEvenly(amount, sharers.length, offset);
    return new Map(sharers.map((p, k) => [p.id, parts[k]]));
  }
  const involved = people.filter((p) => (split.values[p.id] ?? 0) > 0);
  if (split.mode === "exact") return new Map(involved.map((p) => [p.id, split.values[p.id]]));
  const parts = splitByWeights(amount, involved.map((p) => split.values[p.id]), offset);
  return new Map(involved.map((p, k) => [p.id, parts[k]]));
}

/** Short human description for list rows. */
export function describeSplit(split: Split, people: readonly Person[]): string {
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "?";
  if (split.mode === "equal") {
    if (split.among.length === 0) return "split equally with everyone";
    const sharers = resolveSharers(split.among, people);
    return sharers.length === 1 ? `for ${sharers[0].name}` : `split equally ${sharers.length} ways`;
  }
  const parts = people.filter((p) => (split.values[p.id] ?? 0) > 0).map((p) => p.id);
  if (split.mode === "exact") return `exact amounts · ${parts.length} people`;
  if (split.mode === "percent")
    return "by % · " + parts.map((id) => `${nameOf(id)} ${formatPercent(split.values[id])}%`).join(", ");
  return "by shares · " + parts.map((id) => `${nameOf(id)} ×${split.values[id]}`).join(", ");
}

/** Drops people that no longer exist and zero entries; keeps "equal" lists normalised. */
export function cleanSplit(split: Split, people: readonly Person[]): Split {
  if (split.mode === "equal") {
    const valid = split.among.filter((id, i) => split.among.indexOf(id) === i && people.some((p) => p.id === id));
    return { mode: "equal", among: valid.length === people.length ? [] : valid };
  }
  const values: Record<string, number> = {};
  for (const p of people) if ((split.values[p.id] ?? 0) > 0) values[p.id] = split.values[p.id];
  return { mode: split.mode, values };
}

/** True if this person has a non-zero part in a custom (non-equal) split. */
export function hasCustomPart(split: Split, personId: string): boolean {
  return split.mode !== "equal" && (split.values[personId] ?? 0) > 0;
}

// ---------- Per-person input parsing ----------

export type InputResult = { ok: true; value: number } | { ok: false; error: string };

const MONEY_RE = /^(?:(\d{1,7})(?:\.(\d{0,2}))?|\.(\d{1,2}))$/;
const PERCENT_RE = /^(?:(\d{1,3})(?:\.(\d{0,2}))?|\.(\d{1,2}))$/;
const SHARES_RE = /^\d{1,3}$/;

function scaled(m: RegExpExecArray): number {
  const whole = m[3] !== undefined ? "0" : m[1];
  const frac = ((m[3] ?? m[2] ?? "") + "00").slice(0, 2);
  return Number(whole) * 100 + Number(frac);
}

/** Parses one person's box. Empty means 0 (that person isn't part of the split). */
export function parseSplitInput(mode: WeightedMode, raw: string): InputResult {
  const s = raw.trim().replace(/[,\s]/g, "");
  if (s === "") return { ok: true, value: 0 };
  if (mode === "shares") {
    if (!SHARES_RE.test(s)) return { ok: false, error: "Whole number" };
    const v = Number(s);
    return v > MAX_SHARES ? { ok: false, error: `Max ${MAX_SHARES}` } : { ok: true, value: v };
  }
  const m = (mode === "exact" ? MONEY_RE : PERCENT_RE).exec(s);
  if (!m) return { ok: false, error: "Up to 2 decimals" };
  const v = scaled(m);
  if (mode === "percent" && v > FULL_PERCENT) return { ok: false, error: "Max 100%" };
  return { ok: true, value: v };
}

/** Basis points → "33.33", "50", "12.5". */
export function formatPercent(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const frac = bp % 100;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}`;
}

/** Stored value → text for the input box when editing. */
export function valueToInput(mode: WeightedMode, v: number): string {
  if (v === 0) return "";
  if (mode === "shares") return String(v);
  if (mode === "percent") return formatPercent(v);
  const frac = v % 100;
  return frac === 0 ? String(Math.trunc(v / 100)) : `${Math.trunc(v / 100)}.${String(frac).padStart(2, "0")}`;
}

/** "Fill evenly" helper: values that split `amount` evenly between `ids` in the given mode. */
export function evenValues(mode: WeightedMode, amount: number, ids: readonly string[]): Record<string, number> {
  if (ids.length === 0) return {};
  const parts =
    mode === "shares"
      ? ids.map(() => 1)
      : splitEvenly(mode === "exact" ? amount : FULL_PERCENT, ids.length);
  return Object.fromEntries(ids.map((id, k) => [id, parts[k]]));
}
