/**
 * Payments are money that changed hands to settle up (e.g. "Rahul paid Vivek ₹500").
 * They don't change the expense total; they move balances:
 *   the payer's balance goes UP (they owe less), the receiver's goes DOWN (they're owed less).
 */
import { MAX_UNIT_PRICE_MINOR } from "./money";
import type { Person } from "./people";
import { isInt, isObj } from "./storage";

export interface Payment {
  id: string;
  from: string;
  to: string;
  amountMinor: number;
  /** ISO date, YYYY-MM-DD. */
  date: string;
}

export type NewPayment = Omit<Payment, "id">;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns a user-facing problem, or null when the payment can be recorded. */
export function validatePayment(p: NewPayment, people: readonly Person[]): string | null {
  if (!people.some((x) => x.id === p.from)) return "Choose who paid";
  if (!people.some((x) => x.id === p.to)) return "Choose who received it";
  if (p.from === p.to) return "Someone can't pay themselves";
  if (!isInt(p.amountMinor, 1, MAX_UNIT_PRICE_MINOR)) return "Enter an amount";
  if (!DATE_RE.test(p.date)) return "Pick a date";
  return null;
}

/** Applies payments to net balances (paid − share). Returns a new map; input is untouched. */
export function applyPayments(balances: ReadonlyMap<string, number>, payments: readonly Payment[]): Map<string, number> {
  const out = new Map(balances);
  for (const p of payments) {
    if (!out.has(p.from) || !out.has(p.to)) throw new Error("Payment involves an unknown person");
    out.set(p.from, out.get(p.from)! + p.amountMinor);
    out.set(p.to, out.get(p.to)! - p.amountMinor);
  }
  return out;
}

/** Total each person has sent and received in payments. */
export function paymentTotals(payments: readonly Payment[]) {
  const sent = new Map<string, number>();
  const received = new Map<string, number>();
  for (const p of payments) {
    sent.set(p.from, (sent.get(p.from) ?? 0) + p.amountMinor);
    received.set(p.to, (received.get(p.to) ?? 0) + p.amountMinor);
  }
  return { sent, received };
}

export function involvedInPayments(payments: readonly Payment[], personId: string): number {
  return payments.filter((p) => p.from === personId || p.to === personId).length;
}

/** Validates stored payments; missing (older saved data) means none. Returns null if malformed. */
export function parsePayments(raw: unknown, people: readonly Person[]): Payment[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return null;
  const ok = raw.every(
    (p) => isObj(p) && typeof p.id === "string" && validatePayment(p as unknown as NewPayment, people) === null,
  );
  return ok ? (raw as Payment[]) : null;
}

/** Reducer helper: returns the list with the payment added, or the SAME list if it's invalid. */
export function addPayment(payments: Payment[], id: string, p: NewPayment, people: readonly Person[]): Payment[] {
  if (validatePayment(p, people) !== null || payments.some((x) => x.id === id)) return payments;
  return [...payments, { id, from: p.from, to: p.to, amountMinor: p.amountMinor, date: p.date }];
}
