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
 * Net balance per person: positive = should receive money, negative = should pay.
 * The whole grocery bill was paid by one person. Balances always sum to zero.
 */
export function computeBalances(split: SplitResult, paidBy: string | null): Map<string, number> {
  const balances = new Map<string, number>();
  for (const [id, amount] of split.owed) balances.set(id, -amount);
  if (paidBy !== null && balances.has(paidBy)) {
    balances.set(paidBy, (balances.get(paidBy) ?? 0) + split.total);
  }
  return balances;
}
