/**
 * Who paid for an expense. One expense can be paid by several people:
 *   { vivek: 400000, rahul: 200000 }  → Vivek paid ₹4,000 and Rahul ₹2,000 of a ₹6,000 bill.
 * Amounts are paise and must add up EXACTLY to the expense amount.
 */
import { formatMoney, minorToInput, parsePrice } from "./money";
import type { Person } from "./people";

export type Contributions = Record<string, number>;

/** Form state for the "Paid by" control. */
export interface PayerDraft {
  mode: "single" | "multiple";
  /** Payer id in single mode. */
  single: string;
  /** Raw text per person in multiple mode. */
  raw: Record<string, string>;
}

export const singlePayer = (id: string, amount: number): Contributions => ({ [id]: amount });

/** Returns a user-facing problem, or null when the contributions cover `amount` exactly. */
export function validateContributions(amount: number, c: Contributions, people: readonly Person[]): string | null {
  const entries = Object.entries(c);
  if (entries.length === 0) return "Choose who paid";
  for (const [id, v] of entries) {
    if (!people.some((p) => p.id === id)) return "Someone who paid isn't in the group";
    if (!Number.isSafeInteger(v) || v <= 0) return "Paid amounts must be more than 0";
  }
  const paid = entries.reduce((a, [, v]) => a + v, 0);
  if (paid < amount) return `${formatMoney(amount - paid)} left to assign`;
  if (paid > amount) return `${formatMoney(paid - amount)} more than the total`;
  return null;
}

/** Payers in people-list order, e.g. for display. */
export function payersOf(c: Contributions, people: readonly Person[]): { person: Person; amount: number }[] {
  return people.filter((p) => (c[p.id] ?? 0) > 0).map((p) => ({ person: p, amount: c[p.id] }));
}

/** "Vivek paid" or "Vivek ₹4,000.00 + Rahul ₹2,000.00 paid". */
export function describePayers(c: Contributions, people: readonly Person[]): string {
  const list = payersOf(c, people);
  if (list.length === 0) return "Nobody paid";
  if (list.length === 1) return `${list[0].person.name} paid`;
  return list.map((x) => `${x.person.name} ${formatMoney(x.amount)}`).join(" + ") + " paid";
}

export function isPayer(c: Contributions, personId: string): boolean {
  return (c[personId] ?? 0) > 0;
}

/** Keeps only known people with a positive amount. */
export function cleanContributions(c: Contributions, people: readonly Person[]): Contributions {
  const out: Contributions = {};
  for (const p of people) if ((c[p.id] ?? 0) > 0) out[p.id] = c[p.id];
  return out;
}

// ---------- Form helpers ----------

export function draftFrom(c: Contributions | null, people: readonly Person[]): PayerDraft {
  const list = c ? payersOf(c, people) : [];
  if (list.length > 1) {
    const raw: Record<string, string> = {};
    for (const { person, amount } of list) raw[person.id] = minorToInput(amount);
    return { mode: "multiple", single: list[0].person.id, raw };
  }
  return { mode: "single", single: list[0]?.person.id ?? "", raw: {} };
}

export type DraftResult =
  | { ok: true; contributions: Contributions; paidSoFar: number }
  | { ok: false; error: string; paidSoFar: number; badIds: string[] };

/**
 * Turns the form draft into contributions for `amount`.
 * In single mode the chosen person paid everything.
 */
export function readDraft(draft: PayerDraft, amount: number | null, people: readonly Person[]): DraftResult {
  if (draft.mode === "single") {
    const id = people.some((p) => p.id === draft.single) ? draft.single : (people[0]?.id ?? "");
    if (!id) return { ok: false, error: "Choose who paid", paidSoFar: 0, badIds: [] };
    if (amount === null) return { ok: false, error: "Enter the amount first", paidSoFar: 0, badIds: [] };
    return { ok: true, contributions: singlePayer(id, amount), paidSoFar: amount };
  }
  const contributions: Contributions = {};
  const badIds: string[] = [];
  let paidSoFar = 0;
  for (const p of people) {
    const text = (draft.raw[p.id] ?? "").trim();
    if (text === "" || /^0*(\.0*)?$/.test(text)) continue;
    const r = parsePrice(text);
    if (!r.ok) {
      badIds.push(p.id);
      continue;
    }
    contributions[p.id] = r.value;
    paidSoFar += r.value;
  }
  if (badIds.length > 0) return { ok: false, error: "Fix the highlighted amounts", paidSoFar, badIds };
  if (amount === null) return { ok: false, error: "Enter the amount first", paidSoFar, badIds };
  const problem = validateContributions(amount, contributions, people);
  return problem ? { ok: false, error: problem, paidSoFar, badIds } : { ok: true, contributions, paidSoFar };
}
