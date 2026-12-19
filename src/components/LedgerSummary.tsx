import { motion } from "motion/react";
import type { Ledger } from "../lib/ledger";
import { formatMoney } from "../lib/money";
import type { NewPayment, Payment } from "../lib/payments";
import type { Person } from "../lib/people";
import { AnimatedAmount } from "./AnimatedAmount";
import { SettleUp } from "./SettleUp";

const barSpring = { type: "spring", stiffness: 180, damping: 26 } as const;

interface Props {
  people: Person[];
  ledger: Ledger;
  categories: readonly { id: string; label: string; icon: string }[];
  noPeopleText: string;
  payments: Payment[];
  onRecordPayment: (payment: NewPayment) => void;
  onRemovePayment: (id: string) => void;
}

/** Balances, settle-up payments and category breakdown for any multi-payer calculator. */
export function LedgerSummary({ people, ledger, categories, noPeopleText, payments, onRecordPayment, onRemovePayment }: Props) {
  if (people.length === 0 || (ledger.total === 0 && payments.length === 0)) {
    return (
      <section className="ms-card ms-hint">
        {people.length === 0 ? noPeopleText : "Log an expense to see who paid what and who owes whom."}
      </section>
    );
  }

  const spent = categories
    .map((c) => ({ ...c, amount: ledger.byCategory.get(c.id) ?? 0 }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return (
    <>
      <section className="ms-card" aria-label="Balances">
        <h2 className="ms-card-title">Balances</h2>
        <ul className="ms-balances">
          {people.map((p) => {
            const bal = ledger.balance.get(p.id) ?? 0;
            return (
              <motion.li key={p.id} layout className="ms-balance">
                <div className="ms-balance-name">{p.name}</div>
                <div className="ms-balance-detail">
                  paid {formatMoney(ledger.paid.get(p.id) ?? 0)} · share {formatMoney(ledger.share.get(p.id) ?? 0)}
                  {(ledger.sent.get(p.id) ?? 0) > 0 && <> · paid back {formatMoney(ledger.sent.get(p.id)!)}</>}
                  {(ledger.received.get(p.id) ?? 0) > 0 && <> · received {formatMoney(ledger.received.get(p.id)!)}</>}
                </div>
                <div className={`ms-balance-net ${bal > 0 ? "is-pos" : bal < 0 ? "is-neg" : "is-zero"}`}>
                  {bal > 0 ? "still gets " : bal < 0 ? "still owes " : "settled ✓"}
                  {bal !== 0 && <AnimatedAmount value={Math.abs(bal)} />}
                </div>
              </motion.li>
            );
          })}
        </ul>

        <h2 className="ms-card-title ms-mt">Settle up</h2>
        <SettleUp
          people={people}
          transfers={ledger.transfers}
          payments={payments}
          onRecord={onRecordPayment}
          onRemovePayment={onRemovePayment}
          nothingOwedText="Everyone is square. 🎉"
        />
      </section>

      {ledger.total > 0 && (
        <section className="ms-card" aria-label="Spending by category">
          <h2 className="ms-card-title">Where the money went</h2>
          <ul className="ms-shares">
            {spent.map((c) => (
              <motion.li key={c.id} layout className="ms-share">
                <div className="ms-share-line">
                  <span>
                    <span aria-hidden="true">{c.icon}</span> {c.label}
                  </span>
                  <span className="ms-share-amount">
                    {formatMoney(c.amount)} <span className="ms-muted">({Math.round((c.amount / ledger.total) * 100)}%)</span>
                  </span>
                </div>
                <div className="ms-bar" aria-hidden="true">
                  <motion.div
                    className="ms-bar-fill"
                    initial={{ width: 0 }}
                    animate={{ width: `${(c.amount / ledger.total) * 100}%` }}
                    transition={barSpring}
                  />
                </div>
              </motion.li>
            ))}
          </ul>
          <p className="ms-muted ms-mt-sm">
            Per person on average: <strong>{formatMoney(Math.round(ledger.total / people.length))}</strong>
          </p>
        </section>
      )}
    </>
  );
}
