/**
 * Generic splitting & settling logic shared by every expense calculator
 * (groceries, trips, …). All amounts are integer paise.
 */
import type { Person } from "./people";

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/**
 * Resolves a "shared by" list into people, in the stable order of the people list.
 * An EMPTY list means everyone. If every listed person was removed, falls back to
 * everyone rather than letting money disappear.
 */
export function resolveSharers(ids: readonly string[], people: readonly Person[]): Person[] {
  if (ids.length === 0) return [...people];
  const set = new Set(ids);
  const chosen = people.filter((p) => set.has(p.id));
  return chosen.length > 0 ? chosen : [...people];
}

/**
 * Splits `amount` paise into `n` integer parts that add up EXACTLY to `amount`.
 * The leftover paise (amount mod n) go one each to the parts starting at `offset`,
 * so across many expenses the extra paisa rotates instead of always hitting one person.
 */
export function splitEvenly(amount: number, n: number, offset = 0): number[] {
  if (n <= 0) throw new Error("Cannot split between zero people");
  const base = Math.floor(amount / n);
  const remainder = amount - base * n;
  const parts = new Array<number>(n).fill(base);
  for (let k = 0; k < remainder; k++) parts[(offset + k) % n] += 1;
  return parts;
}

/**
 * Turns net balances (positive = should receive, negative = should pay) into the
 * payments needed to settle up. Greedy: largest debtor pays largest creditor,
 * giving at most n − 1 transfers.
 */
export function settleUp(balances: ReadonlyMap<string, number>): Transfer[] {
  const creditors = [...balances].filter(([, b]) => b > 0).map(([id, b]) => ({ id, amt: b }));
  const debtors = [...balances].filter(([, b]) => b < 0).map(([id, b]) => ({ id, amt: -b }));
  creditors.sort((a, b) => b.amt - a.amt);
  debtors.sort((a, b) => b.amt - a.amt);

  const transfers: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amt, creditors[j].amt);
    if (amount > 0) transfers.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].amt -= amount;
    creditors[j].amt -= amount;
    if (debtors[i].amt === 0) i++;
    if (creditors[j].amt === 0) j++;
  }
  return transfers;
}

/**
 * Splits `amount` paise in proportion to integer `weights` (percent basis points,
 * shares, …) using the largest-remainder method: parts are integers, proportional,
 * and add up EXACTLY to `amount`. Zero-weight entries always get 0.
 * Ties for the leftover paise rotate with `offset`, like splitEvenly.
 */
export function splitByWeights(amount: number, weights: readonly number[], offset = 0): number[] {
  const n = weights.length;
  const total = weights.reduce((a, b) => a + b, 0);
  if (n === 0 || total <= 0) throw new Error("Cannot split with no weight");
  const parts = new Array<number>(n);
  const remainders = new Array<number>(n);
  let assigned = 0;
  for (let i = 0; i < n; i++) {
    const numerator = amount * weights[i]; // ≤ 1e8 × 1e4: exact integer
    parts[i] = Math.floor(numerator / total);
    remainders[i] = numerator - parts[i] * total;
    assigned += parts[i];
  }
  const rotated = (i: number) => (i - (offset % n) + n) % n;
  const order = [...weights.keys()]
    .filter((i) => weights[i] > 0)
    .sort((a, b) => remainders[b] - remainders[a] || rotated(a) - rotated(b));
  for (let k = 0; k < amount - assigned; k++) parts[order[k]] += 1;
  return parts;
}
