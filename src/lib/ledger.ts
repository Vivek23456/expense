import { sum } from "./money";
import type { Contributions } from "./payers";
import type { Person } from "./people";
import { applyPayments, paymentTotals, type Payment } from "./payments";
import { settleUp, type Transfer } from "./settle";

/** One expense, already split: `parts` maps person id → paise they owe for it. */
export interface LedgerEntry {
  amountMinor: number;
  /** Who paid how much; must add up to amountMinor. */
  paidBy: Contributions;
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
  /** Settle-up payments each person has sent / received so far. */
  sent: Map<string, number>;
  received: Map<string, number>;
  /**
   * What's STILL outstanding after payments: paid − share + sent − received.
   * Positive = still gets money back, negative = still owes. Always sums to zero.
   */
  balance: Map<string, number>;
  byCategory: Map<string, number>;
  /** Fewest payments that settle the REMAINING balances. */
  transfers: Transfer[];
}

/** Shared by every multi-payer calculator (trip, any expense, …). */
export function buildLedger(
  entries: readonly LedgerEntry[],
  people: readonly Person[],
  payments: readonly Payment[] = [],
): Ledger {
  const zero = () => new Map<string, number>(people.map((p) => [p.id, 0]));
  const paid = zero();
  const share = zero();
  const byCategory = new Map<string, number>();
  const total = sum(entries.map((e) => e.amountMinor));

  for (const e of entries) {
    byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amountMinor);
    if (people.length === 0) continue;
    // Reducers guarantee these invariants; fail loudly rather than show wrong money.
    if (sum([...e.parts.values()]) !== e.amountMinor) throw new Error("Expense parts do not add up");
    if (sum(Object.values(e.paidBy)) !== e.amountMinor) throw new Error("Expense payers do not add up");
    for (const [id, amount] of Object.entries(e.paidBy)) {
      if (!paid.has(id)) throw new Error("Expense has an unknown payer");
      paid.set(id, paid.get(id)! + amount);
    }
    for (const [id, part] of e.parts) {
      if (!share.has(id)) throw new Error("Expense is split with an unknown person");
      share.set(id, share.get(id)! + part);
    }
  }

  const beforePayments = new Map<string, number>(people.map((p) => [p.id, paid.get(p.id)! - share.get(p.id)!]));
  const balance = applyPayments(beforePayments, payments);
  const { sent, received } = paymentTotals(payments);
  return { total, paid, share, sent, received, balance, byCategory, transfers: settleUp(balance) };
}
