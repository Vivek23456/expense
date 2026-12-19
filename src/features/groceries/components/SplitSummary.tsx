import { motion } from "motion/react";
import type { Transfer } from "../../../lib/settle";
import { SettleUpList } from "../../../components/SettleUpList";
import type { SplitResult } from "../lib/split";
import type { Person } from "../model/types";
import { AnimatedAmount } from "../../../components/AnimatedAmount";

interface Props {
  people: Person[];
  paidBy: string | null;
  split: SplitResult;
  transfers: Transfer[];
}

export function SplitSummary({ people, paidBy, split, transfers }: Props) {
  if (people.length === 0) {
    return (
      <section className="ms-card ms-hint">
        Add the people sharing these groceries to see who owes what.
      </section>
    );
  }

  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  const payer = paidBy ? nameOf(paidBy) : null;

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

      <h2 className="ms-card-title ms-mt">Settle up</h2>
      {split.total === 0 ? (
        <p className="ms-muted">Nothing to settle yet.</p>
      ) : transfers.length === 0 ? (
        <p className="ms-muted">All settled — {payer ?? "the payer"} covered only their own share.</p>
      ) : (
        <SettleUpList transfers={transfers} people={people} />
      )}
    </section>
  );
}
