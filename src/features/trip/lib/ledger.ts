import { buildLedger, type Ledger } from "../../../lib/ledger";
import type { Payment } from "../../../lib/payments";
import type { Person } from "../../../lib/people";
import { resolveSharers, splitEvenly } from "../../../lib/settle";
import type { Expense } from "../model/types";

export type { Ledger };

/** Trip expenses are always split equally among the chosen people. */
export function computeLedger(
  expenses: readonly Expense[],
  people: readonly Person[],
  payments: readonly Payment[] = [],
): Ledger {
  const entries = expenses.map((e, index) => {
    const sharers = resolveSharers(e.splitAmong, people);
    const parts = sharers.length > 0 ? splitEvenly(e.amountMinor, sharers.length, index) : [];
    return {
      amountMinor: e.amountMinor,
      paidBy: e.paidBy,
      category: e.category,
      parts: new Map(sharers.map((p, k) => [p.id, parts[k]])),
    };
  });
  return buildLedger(entries, people, payments);
}
