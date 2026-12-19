import { AnimatePresence, motion } from "motion/react";
import { formatMoney, minorToInput, parsePrice } from "../lib/money";
import type { PayerDraft } from "../lib/payers";
import type { Person } from "../lib/people";

const MULTI = "__several__";

interface SelectProps {
  id: string;
  people: Person[];
  draft: PayerDraft;
  onChange: (draft: PayerDraft) => void;
}

/** "Paid by" dropdown: one person, or "Several people…" which opens the amount rows. */
export function PayerSelect({ id, people, draft, onChange }: SelectProps) {
  const single = people.some((p) => p.id === draft.single) ? draft.single : (people[0]?.id ?? "");
  return (
    <select
      id={id}
      value={draft.mode === "multiple" ? MULTI : single}
      onChange={(e) => {
        const v = e.target.value;
        if (v === MULTI) {
          // Start with the current single payer's row, so it's obvious where to type.
          onChange({ ...draft, mode: "multiple", single, raw: draft.mode === "multiple" ? draft.raw : {} });
        } else {
          onChange({ ...draft, mode: "single", single: v });
        }
      }}
    >
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
      {people.length >= 2 && <option value={MULTI}>Several people</option>}
    </select>
  );
}

interface RowsProps {
  people: Person[];
  /** Expense amount in paise, or null while the amount box is empty/invalid. */
  amount: number | null;
  draft: PayerDraft;
  onChange: (draft: PayerDraft) => void;
  /** Problem to show after a submit attempt. */
  error: string | null;
}

/** Per-person "how much did you pay" rows with a live "left to assign" line. */
export function PayerRows({ people, amount, draft, onChange, error }: RowsProps) {
  const parsed = people.map((p) => {
    const text = (draft.raw[p.id] ?? "").trim();
    const r = text === "" ? { ok: true as const, value: 0 } : parsePrice(text);
    return { person: p, text, ok: r.ok || /^0*(\.0*)?$/.test(text), value: r.ok ? r.value : 0 };
  });
  const paid = parsed.reduce((a, x) => a + x.value, 0);
  const left = amount === null ? null : amount - paid;

  const setRaw = (id: string, value: string) => onChange({ ...draft, raw: { ...draft.raw, [id]: value } });

  let status: { tone: "ok" | "warn"; text: string };
  if (amount === null) status = { tone: "warn", text: "Enter the amount above first" };
  else if (left === 0) status = { tone: "ok", text: `Adds up to ${formatMoney(amount)} ✓` };
  else if (left! > 0) status = { tone: "warn", text: `${formatMoney(left!)} left to assign` };
  else status = { tone: "warn", text: `${formatMoney(-left!)} more than the total` };

  return (
    <AnimatePresence initial={false}>
      {draft.mode === "multiple" && (
        <motion.fieldset
          className="ms-fieldset ms-payers"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
        >
          <legend>Who paid how much</legend>
          <div className="ms-weights">
            {parsed.map(({ person, ok, value }) => (
              <div key={person.id} className="ms-weight-row">
                <label htmlFor={`payer-${person.id}`}>{person.name}</label>
                <div className="ms-weight-input">
                  <span className="ms-currency" aria-hidden="true">₹</span>
                  <input
                    id={`payer-${person.id}`}
                    className="has-prefix"
                    value={draft.raw[person.id] ?? ""}
                    onChange={(e) => setRaw(person.id, e.target.value)}
                    inputMode="decimal"
                    placeholder="0"
                    autoComplete="off"
                    aria-invalid={!ok}
                  />
                </div>
                <span className="ms-weight-preview">
                  {!ok ? (
                    <span className="ms-error-inline">Up to 2 decimals</span>
                  ) : left !== null && left > 0 ? (
                    <button
                      type="button"
                      className="ms-link-btn ms-rest-btn"
                      onClick={() => setRaw(person.id, minorToInput(value + left))}
                      title={`${person.name} paid the remaining ${formatMoney(left)}`}
                    >
                      + rest
                    </button>
                  ) : null}
                </span>
              </div>
            ))}

            <div className="ms-weight-footer">
              <motion.span
                key={status.text}
                className={status.tone === "ok" ? "ms-status-ok" : "ms-status-warn"}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                aria-live="polite"
              >
                {status.text}
              </motion.span>
              <span className="ms-muted ms-paid-so-far">paid so far {formatMoney(paid)}</span>
            </div>
          </div>
          <AnimatePresence>
            {/* The live status line already says "₹X left to assign"; don't repeat it. */}
            {error && error !== status.text && (
              <motion.p
                className="ms-error"
                role="alert"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>
        </motion.fieldset>
      )}
    </AnimatePresence>
  );
}
