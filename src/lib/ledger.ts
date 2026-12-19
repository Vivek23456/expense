import { sum } from "./money";
import type { Person } from "./people";
import { settleUp, type Transfer } from "./settle";

/** One expense, already split: `parts` maps person id → paise they owe for it. */
export interface LedgerEntry {
  amountMinor: number;
  paidBy: string;
  category: string;
  parts: ReadonlyMap<string, number>;
}

export interface Ledger {
  /** Sum of every expense, in paise. */
  total: number;
  /** How much each person actually paid out of pocket. */
  paid: Map<string, number>;
  /** Each person's fair share of the expenses they took part in. */
  share: Map<string, number>;
  /** paid − share: positive gets money back, negative owes. Always sums to zero. */
  balance: Map<string, number>;
  byCategory: Map<string, number>;
  transfers: Transfer[];
}

/** Shared by every multi-payer calculator (trip, any expense, …). */
export function buildLedger(entries: readonly LedgerEntry[], people: readonly Person[]): Ledger {
  const zero = () => new Map<string, number>(people.map((p) => [p.id, 0]));
  const paid = zero();
  const share = zero();
  const byCategory = new Map<string, number>();
  const total = sum(entries.map((e) => e.amountMinor));

  for (const e of entries) {
    byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amountMinor);
    if (people.length === 0) continue;
    // Reducers guarantee these invariants; fail loudly rather than show wrong money.
    if (!paid.has(e.paidBy)) throw new Error("Expense has an unknown payer");
    if (sum([...e.parts.values()]) !== e.amountMinor) throw new Error("Expense parts do not add up");
    paid.set(e.paidBy, paid.get(e.paidBy)! + e.amountMinor);
    for (const [id, part] of e.parts) {
      if (!share.has(id)) throw new Error("Expense is split with an unknown person");
      share.set(id, share.get(id)! + part);
    }
  }

  const balance = new Map<string, number>(people.map((p) => [p.id, paid.get(p.id)! - share.get(p.id)!]));
  return { total, paid, share, balance, byCategory, transfers: settleUp(balance) };
}
