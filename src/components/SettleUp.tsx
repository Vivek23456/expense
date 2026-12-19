import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { formatShortDate, todayISO } from "../lib/dates";
import { formatMoney, minorToInput, parsePrice } from "../lib/money";
import type { NewPayment, Payment } from "../lib/payments";
import { validatePayment } from "../lib/payments";
import type { Person } from "../lib/people";
import type { Transfer } from "../lib/settle";
import { FieldError } from "./Field";

interface Props {
  people: Person[];
  /** Suggested payments for what's STILL owed. */
  transfers: Transfer[];
  /** Payments already made. */
  payments: Payment[];
  onRecord: (payment: NewPayment) => void;
  onRemovePayment: (id: string) => void;
  /** Shown when there were no debts at all (nothing to settle). */
  nothingOwedText: string;
}

const keyOf = (t: Transfer) => `${t.from}->${t.to}`;

/**
 * "Who pays whom" with one-tap "Paid" / partial payments, plus a payment history.
 * Every recorded payment reduces the remaining balances, so the suggestions update.
 */
export function SettleUp({ people, transfers, payments, onRecord, onRemovePayment, nothingOwedText }: Props) {
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  const [partialKey, setPartialKey] = useState<string | null>(null);
  const [partialAmount, setPartialAmount] = useState("");
  const [partialError, setPartialError] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);

  function openPartial(t: Transfer) {
    setPartialKey(keyOf(t));
    setPartialAmount(minorToInput(t.amount));
    setPartialError(null);
  }

  function savePartial(e: FormEvent, t: Transfer) {
    e.preventDefault();
    const r = parsePrice(partialAmount);
    if (!r.ok) return setPartialError(r.error);
    if (r.value > t.amount) return setPartialError(`${nameOf(t.from)} only owes ${formatMoney(t.amount)} here`);
    onRecord({ from: t.from, to: t.to, amountMinor: r.value, date: todayISO() });
    setPartialKey(null);
  }

  const allSettled = transfers.length === 0;

  return (
    <div className="ms-settle">
      {allSettled ? (
        <motion.p
          key="settled"
          className={payments.length > 0 ? "ms-settled" : "ms-muted"}
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 18 }}
        >
          {payments.length > 0 ? "🎉 All settled up!" : nothingOwedText}
        </motion.p>
      ) : (
        <ul className="ms-transfers">
          <AnimatePresence initial={false}>
            {transfers.map((t) => {
              const k = keyOf(t);
              const open = partialKey === k;
              return (
                <motion.li
                  key={k}
                  layout
                  className="ms-transfer ms-transfer-col"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
                >
                  <div className="ms-transfer-line">
                    <span>
                      <strong>{nameOf(t.from)}</strong> pays <strong>{nameOf(t.to)}</strong>
                    </span>
                    <motion.span
                      key={t.amount}
                      className="ms-transfer-amount"
                      initial={{ opacity: 0.3, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                    >
                      {formatMoney(t.amount)}
                    </motion.span>
                  </div>

                  {open ? (
                    <form className="ms-partial" onSubmit={(e) => savePartial(e, t)} noValidate>
                      <div className="ms-price-group">
                        <span className="ms-currency" aria-hidden="true">₹</span>
                        <input
                          aria-label={`Amount ${nameOf(t.from)} paid`}
                          value={partialAmount}
                          onChange={(e) => {
                            setPartialAmount(e.target.value);
                            setPartialError(null);
                          }}
                          inputMode="decimal"
                          autoFocus
                          aria-invalid={!!partialError}
                        />
                      </div>
                      <button type="submit" className="ms-btn ms-btn-primary ms-btn-sm">
                        Save
                      </button>
                      <button type="button" className="ms-btn ms-btn-ghost ms-btn-sm" onClick={() => setPartialKey(null)}>
                        Cancel
                      </button>
                      <div className="ms-partial-error">
                        <FieldError error={partialError} />
                      </div>
                    </form>
                  ) : (
                    <div className="ms-transfer-actions">
                      <motion.button
                        type="button"
                        className="ms-btn ms-btn-good ms-btn-sm"
                        whileTap={{ scale: 0.93 }}
                        onClick={() => onRecord({ from: t.from, to: t.to, amountMinor: t.amount, date: todayISO() })}
                        aria-label={`Mark ${nameOf(t.from)} paid ${nameOf(t.to)} ${formatMoney(t.amount)}`}
                      >
                        ✓ Paid
                      </motion.button>
                      <button type="button" className="ms-btn ms-btn-ghost ms-btn-sm" onClick={() => openPartial(t)}>
                        Paid part
                      </button>
                    </div>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}

      {people.length >= 2 && (
        <div className="ms-custom-payment">
          {customOpen ? (
            <CustomPaymentForm
              people={people}
              onCancel={() => setCustomOpen(false)}
              onSave={(p) => {
                onRecord(p);
                setCustomOpen(false);
              }}
            />
          ) : (
            <button type="button" className="ms-link-btn" onClick={() => setCustomOpen(true)}>
              + Record a different payment
            </button>
          )}
        </div>
      )}

      {payments.length > 0 && (
        <>
          <h3 className="ms-subtitle">Payments made</h3>
          <ul className="ms-payments">
            <AnimatePresence initial={false}>
              {[...payments].reverse().map((p) => (
                <motion.li
                  key={p.id}
                  layout
                  className="ms-payment"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                >
                  <span className="ms-payment-check" aria-hidden="true">✓</span>
                  <span className="ms-payment-text">
                    {nameOf(p.from)} paid {nameOf(p.to)} <span className="ms-muted">· {formatShortDate(p.date)}</span>
                  </span>
                  <span className="ms-payment-amount">{formatMoney(p.amountMinor)}</span>
                  <button
                    type="button"
                    className="ms-icon-btn danger"
                    onClick={() => onRemovePayment(p.id)}
                    aria-label={`Remove payment of ${formatMoney(p.amountMinor)} from ${nameOf(p.from)} to ${nameOf(p.to)}`}
                    title="Remove this payment"
                  >
                    ×
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </>
      )}
    </div>
  );
}

function CustomPaymentForm({
  people,
  onSave,
  onCancel,
}: {
  people: Person[];
  onSave: (p: NewPayment) => void;
  onCancel: () => void;
}) {
  const [from, setFrom] = useState(people[0]?.id ?? "");
  const [to, setTo] = useState(people[1]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const r = parsePrice(amount);
    if (!r.ok) return setError(r.error);
    const payment: NewPayment = { from, to, amountMinor: r.value, date: todayISO() };
    const problem = validatePayment(payment, people);
    if (problem) return setError(problem);
    onSave(payment);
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
        <select aria-label="Who paid" value={from} onChange={(e) => { setFrom(e.target.value); setError(null); }}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <span className="ms-muted">paid</span>
        <select aria-label="Who received" value={to} onChange={(e) => { setTo(e.target.value); setError(null); }}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <div className="ms-price-group">
          <span className="ms-currency" aria-hidden="true">₹</span>
          <input
            aria-label="Amount paid"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setError(null); }}
            placeholder="0.00"
            inputMode="decimal"
            aria-invalid={!!error}
          />
        </div>
      </div>
      <FieldError error={error} />
      <div className="ms-custom-actions">
        <button type="button" className="ms-btn ms-btn-ghost ms-btn-sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="ms-btn ms-btn-primary ms-btn-sm">
          Record payment
        </button>
      </div>
    </motion.form>
  );
}
