import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { FieldError } from "../../../components/Field";
import { formatMoney, parsePrice } from "../../../lib/money";
import type { Person } from "../../../lib/people";

interface Props {
  people: Person[];
  total: number;
  paidBy: string | null;
  partPayers: Record<string, number>;
  onSetPartPayer: (id: string, amountMinor: number) => void;
}

/**
 * Who paid at the till. Others can have paid part of the bill;
 * the main payer is shown covering whatever is left.
 */
export function BillPayers({ people, total, paidBy, partPayers, onSetPartPayer }: Props) {
  const [adding, setAdding] = useState(false);
  const main = people.find((p) => p.id === paidBy);
  if (!main) return null;

  const others = people.filter((p) => (partPayers[p.id] ?? 0) > 0);
  const othersTotal = others.reduce((a, p) => a + partPayers[p.id], 0);
  const rest = total - othersTotal;
  const candidates = people.filter((p) => p.id !== main.id && !(partPayers[p.id] > 0));

  return (
    <div className="ms-bill-payers">
      <h3 className="ms-subtitle">Who paid the bill</h3>
      <ul className="ms-payments">
        <AnimatePresence initial={false}>
          {others.map((p) => (
            <motion.li
              key={p.id}
              layout
              className="ms-payment"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
            >
              <span className="ms-payment-check" aria-hidden="true">₹</span>
              <span className="ms-payment-text">{p.name} paid part</span>
              <span className="ms-payment-amount">{formatMoney(partPayers[p.id])}</span>
              <button
                type="button"
                className="ms-icon-btn danger"
                onClick={() => onSetPartPayer(p.id, 0)}
                aria-label={`Remove ${p.name}'s part payment`}
                title="Remove"
              >
                ×
              </button>
            </motion.li>
          ))}
          <motion.li key="main" layout className="ms-payment">
            <span className="ms-payment-check" aria-hidden="true">₹</span>
            <span className="ms-payment-text">
              {main.name} paid {others.length > 0 ? <span className="ms-muted">the rest</span> : "it all"}
            </span>
            <span className={`ms-payment-amount ${rest < 0 ? "ms-error-inline" : ""}`}>{formatMoney(rest)}</span>
            <span />
          </motion.li>
        </AnimatePresence>
      </ul>

      {rest < 0 && (
        <p className="ms-error" role="alert">
          Others paid {formatMoney(-rest)} more than the bill. Check the amounts.
        </p>
      )}

      {candidates.length > 0 &&
        (adding ? (
          <AddPartForm
            candidates={candidates}
            left={Math.max(rest, 0)}
            onCancel={() => setAdding(false)}
            onSave={(id, amount) => {
              onSetPartPayer(id, amount);
              setAdding(false);
            }}
          />
        ) : (
          <button type="button" className="ms-link-btn" onClick={() => setAdding(true)}>
            + Someone else paid part
          </button>
        ))}
    </div>
  );
}

function AddPartForm({
  candidates,
  left,
  onSave,
  onCancel,
}: {
  candidates: Person[];
  left: number;
  onSave: (id: string, amountMinor: number) => void;
  onCancel: () => void;
}) {
  const [id, setId] = useState(candidates[0].id);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const r = parsePrice(amount);
    if (!r.ok) return setError(r.error);
    if (r.value > left) return setError(`Only ${formatMoney(left)} of the bill is left`);
    onSave(id, r.value);
  }

  return (
    <motion.form
      className="ms-custom-form"
      onSubmit={handleSubmit}
      noValidate
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
    >
      <div className="ms-custom-grid">
        <select aria-label="Who paid part" value={id} onChange={(e) => setId(e.target.value)}>
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <span className="ms-muted">paid</span>
        <div className="ms-price-group">
          <span className="ms-currency" aria-hidden="true">₹</span>
          <input
            aria-label="Amount paid"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(null);
            }}
            placeholder="0.00"
            inputMode="decimal"
            autoFocus
            aria-invalid={!!error}
          />
        </div>
      </div>
      <p className="ms-muted ms-left-hint">{formatMoney(left)} of the bill left</p>
      <FieldError error={error} />
      <div className="ms-custom-actions">
        <button type="button" className="ms-btn ms-btn-ghost ms-btn-sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="ms-btn ms-btn-primary ms-btn-sm">
          Save
        </button>
      </div>
    </motion.form>
  );
}
