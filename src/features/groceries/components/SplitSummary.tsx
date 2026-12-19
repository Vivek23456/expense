import { motion } from "motion/react";
import { AnimatedAmount } from "../../../components/AnimatedAmount";
import { SettleUp } from "../../../components/SettleUp";
import type { NewPayment, Payment } from "../../../lib/payments";
import type { Transfer } from "../../../lib/settle";
import type { SplitResult } from "../lib/split";
import type { Person } from "../model/types";
import { BillPayers } from "./BillPayers";

interface Props {
  people: Person[];
  paidBy: string | null;
  split: SplitResult;
  /** Suggested payments for what's STILL owed after recorded payments. */
  transfers: Transfer[];
  partPayers: Record<string, number>;
  onSetPartPayer: (id: string, amountMinor: number) => void;
  payments: Payment[];
  onRecordPayment: (payment: NewPayment) => void;
  onRemovePayment: (id: string) => void;
}

export function SplitSummary({
  people,
  paidBy,
  split,
  transfers,
  partPayers,
  onSetPartPayer,
  payments,
  onRecordPayment,
  onRemovePayment,
}: Props) {
  if (people.length === 0) {
    return (
      <section className="ms-card ms-hint">
        Add the people sharing these groceries to see who owes what.
      </section>
    );
  }

  const payer = people.find((p) => p.id === paidBy)?.name ?? "the payer";

  return (
    <section className="ms-card" aria-label="Split summary">
      <h2 className="ms-card-title">Each person's share</h2>

      <ul className="ms-shares">
        {people.map((p) => {
          const amount = split.owed.get(p.id) ?? 0;
          const pct = split.total > 0 ? (amount / split.total) * 100 : 0;
          return (
            <motion.li key={p.id} layout className="ms-share">
              <div className="ms-share-line">
                <span>
                  {p.name}
                  {p.id === paidBy && <span className="ms-badge">paid</span>}
                </span>
                <AnimatedAmount value={amount} className="ms-share-amount" />
              </div>
              <div className="ms-bar" aria-hidden="true">
                <motion.div
                  className="ms-bar-fill"
                  initial={false}
                  animate={{ width: `${pct}%` }}
                  transition={{ type: "spring", stiffness: 180, damping: 26 }}
                />
              </div>
            </motion.li>
          );
        })}
      </ul>

      {people.length >= 2 && (
        <BillPayers
          people={people}
          total={split.total}
          paidBy={paidBy}
          partPayers={partPayers}
          onSetPartPayer={onSetPartPayer}
        />
      )}

      <h2 className="ms-card-title ms-mt">Settle up</h2>
      {split.total === 0 && payments.length === 0 ? (
        <p className="ms-muted">Nothing to settle yet.</p>
      ) : (
        <SettleUp
          people={people}
          transfers={transfers}
          payments={payments}
          onRecord={onRecordPayment}
          onRemovePayment={onRemovePayment}
          nothingOwedText={`All settled — ${payer} covered only their own share.`}
        />
      )}
    </section>
  );
}
