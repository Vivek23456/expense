import { AnimatePresence, motion } from "motion/react";
import { formatMoney } from "../lib/money";
import { AnimatedAmount } from "./AnimatedAmount";

export interface ExpenseRow {
  id: string;
  title: string;
  amountMinor: number;
  icon: string;
  iconLabel: string;
  /** Secondary line, e.g. "Rahul paid · split 3 ways · 19 Dec". */
  meta: string;
}

interface Props {
  rows: ExpenseRow[];
  total: number;
  editingId: string | null;
  totalLabel: string;
  emptyIcon: string;
  emptyText: string;
  onEdit: (id: string) => void;
  onRemove: (id: string) => void;
}

/** Expense list with the amount on the right and an animated total at the end. */
export function ExpenseRows({ rows, total, editingId, totalLabel, emptyIcon, emptyText, onEdit, onRemove }: Props) {
  return (
    <section className="ms-card ms-list-card" aria-label="Expenses">
      <div className="ms-list-head">
        <span>Expense</span>
        <span>Amount</span>
      </div>

      <ul className="ms-list">
        <AnimatePresence initial={false}>
          {rows.length === 0 && (
            <motion.li
              key="empty"
              className="ms-empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <span className="ms-empty-icon" aria-hidden="true">{emptyIcon}</span>
              {emptyText}
            </motion.li>
          )}

          {rows.map((r) => (
            <motion.li
              key={r.id}
              layout
              className={`ms-row ${r.id === editingId ? "is-editing" : ""}`}
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 60, transition: { duration: 0.2 } }}
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
            >
              <div className="ms-row-lead">
                <span className="ms-cat-icon" title={r.iconLabel} aria-hidden="true">
                  {r.icon}
                </span>
                <div className="ms-row-main">
                  <div className="ms-row-name">{r.title}</div>
                  <div className="ms-row-meta">{r.meta}</div>
                </div>
              </div>

              <div className="ms-row-side">
                <div className="ms-row-cost">{formatMoney(r.amountMinor)}</div>
                <div className="ms-row-actions">
                  <button type="button" className="ms-icon-btn" onClick={() => onEdit(r.id)} aria-label={`Edit ${r.title}`} title="Edit">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="ms-icon-btn danger"
                    onClick={() => onRemove(r.id)}
                    aria-label={`Remove ${r.title}`}
                    title="Remove"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
                    </svg>
                  </button>
                </div>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <motion.div layout="position" className="ms-total-row">
        <span>
          {totalLabel}{" "}
          <span className="ms-muted">
            ({rows.length} {rows.length === 1 ? "expense" : "expenses"})
          </span>
        </span>
        <AnimatedAmount value={total} className="ms-total-amount" />
      </motion.div>
    </section>
  );
}
