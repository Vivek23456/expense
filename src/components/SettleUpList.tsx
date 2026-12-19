import { AnimatePresence, motion } from "motion/react";
import { formatMoney } from "../lib/money";
import type { Person } from "../lib/people";
import type { Transfer } from "../lib/settle";

/** "Rahul pays Vivek ₹120.00" rows, shared by every calculator. */
export function SettleUpList({ transfers, people }: { transfers: Transfer[]; people: Person[] }) {
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  return (
    <ul className="ms-transfers">
      <AnimatePresence initial={false}>
        {transfers.map((t) => (
          <motion.li
            key={`${t.from}->${t.to}`}
            layout
            className="ms-transfer"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
          >
            <span>
              <strong>{nameOf(t.from)}</strong> pays <strong>{nameOf(t.to)}</strong>
            </span>
            <span className="ms-transfer-amount">{formatMoney(t.amount)}</span>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
