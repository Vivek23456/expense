import { lineCost, sum } from "../../../lib/money";
import type { Person } from "../../../lib/people";
import { resolveSharers, splitEvenly } from "../../../lib/settle";
import type { GroceryItem } from "../model/types";

export interface SplitResult {
  /** Grand total of all items, in paise. */
  total: number;
  /** What each person owes for their share of the items, keyed by person id. */
  owed: Map<string, number>;
}

export function sharersOf(item: GroceryItem, people: readonly Person[]): Person[] {
  return resolveSharers(item.sharedBy, people);
}

export function computeSplit(items: readonly GroceryItem[], people: readonly Person[]): SplitResult {
  const owed = new Map<string, number>(people.map((p) => [p.id, 0]));
  const total = sum(items.map((i) => lineCost(i.unitPriceMinor, i.qtyMilli)));
  if (people.length === 0) return { total, owed };

  items.forEach((item, index) => {
    const sharers = sharersOf(item, people);
    const parts = splitEvenly(lineCost(item.unitPriceMinor, item.qtyMilli), sharers.length, index);
    sharers.forEach((p, k) => owed.set(p.id, (owed.get(p.id) ?? 0) + parts[k]));
  });

  return { total, owed };
}

/**
 * How much each person paid at the till: every part-payer paid their amount and
 * the main payer paid what was left. Always adds up to the bill total.
 */
export function computePaid(
  total: number,
  paidBy: string | null,
  partPayers: Readonly<Record<string, number>> = {},
): Map<string, number> {
  const paid = new Map<string, number>();
  if (paidBy === null) return paid;
  let others = 0;
  for (const [id, amount] of Object.entries(partPayers)) {
    if (id === paidBy) continue;
    paid.set(id, amount);
    others += amount;
  }
  paid.set(paidBy, total - others); // the rest (negative only if others overpaid the bill)
  return paid;
}

/**
 * Net balance per person: positive = should receive money, negative = should pay.
 * Balances always sum to zero.
 */
export function computeBalances(
  split: SplitResult,
  paidBy: string | null,
  partPayers: Readonly<Record<string, number>> = {},
): Map<string, number> {
  const balances = new Map<string, number>();
  for (const [id, amount] of split.owed) balances.set(id, -amount);
  if (paidBy === null || !balances.has(paidBy)) return balances;
  for (const [id, amount] of computePaid(split.total, paidBy, partPayers)) {
    if (balances.has(id)) balances.set(id, balances.get(id)! + amount);
  }
  return balances;
}
