import { motion } from "motion/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Field, FieldError } from "../../../components/Field";
import { todayISO } from "../../../lib/dates";
import { PayerRows, PayerSelect } from "../../../components/Payers";
import { formatMoney, minorToInput, parsePrice } from "../../../lib/money";
import { draftFrom, readDraft, type PayerDraft } from "../../../lib/payers";
import { toggleSharer, type Person } from "../../../lib/people";
import { resolveSharers, splitEvenly } from "../../../lib/settle";
import { CATEGORIES, type CategoryId, type Expense, type NewExpense } from "../model/types";

const MAX_TITLE = 60;

interface Props {
  people: Person[];
  editing: Expense | null;
  onSubmit: (expense: NewExpense) => void;
  onCancelEdit: () => void;
}

export function ExpenseForm({ people, editing, onSubmit, onCancelEdit }: Props) {
  const uid = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [amount, setAmount] = useState(editing ? minorToInput(editing.amountMinor) : "");
  const [category, setCategory] = useState<CategoryId>(editing?.category ?? "food");
  const [payerDraft, setPayerDraft] = useState<PayerDraft>(() => draftFrom(editing?.paidBy ?? null, people));
  const [splitAmong, setSplitAmong] = useState<string[]>(editing?.splitAmong ?? []);
  const [date, setDate] = useState(editing?.date ?? todayISO());
  const [showErrors, setShowErrors] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);

  // If the chosen payer was removed, fall back to the first person.
  const sharers = resolveSharers(splitAmong, people);
  const sharerIds = new Set(sharers.map((p) => p.id));

  const trimmed = title.trim();
  const titleError = trimmed === "" ? "What was it for?" : trimmed.length > MAX_TITLE ? "Title is too long" : null;
  const amountResult = parsePrice(amount);
  const payerResult = readDraft(payerDraft, amountResult.ok ? amountResult.value : null, people);
  const dateError = /^\d{4}-\d{2}-\d{2}$/.test(date) ? null : "Pick a date";

  const errors = {
    title: showErrors ? titleError : null,
    amount: showErrors && !amountResult.ok ? amountResult.error : null,
    date: showErrors ? dateError : null,
  };

  let preview: string | null = null;
  if (amountResult.ok && sharers.length > 0) {
    const parts = splitEvenly(amountResult.value, sharers.length);
    const lo = Math.min(...parts);
    const hi = Math.max(...parts);
    preview =
      sharers.length === 1
        ? `${sharers[0].name} pays all ${formatMoney(amountResult.value)}`
        : `${formatMoney(amountResult.value)} ÷ ${sharers.length} = ${lo === hi ? formatMoney(lo) : `${formatMoney(lo)}–${formatMoney(hi)}`} each`;
  }

  if (people.length === 0) {
    return <p className="ms-hint">👋 Add the people on this trip first (on the right), then log expenses here.</p>;
  }

  function handleToggle(personId: string) {
    const next = toggleSharer(splitAmong, personId, people);
    if (next === null) {
      setSplitError("At least one person must share the expense");
      return;
    }
    setSplitError(null);
    setSplitAmong(next);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (titleError || !amountResult.ok || dateError || !payerResult.ok) {
      setShowErrors(true);
      return;
    }
    onSubmit({ title: trimmed, amountMinor: amountResult.value, category, paidBy: payerResult.contributions, splitAmong, date });
    if (!editing) {
      // Keep payer, category, date and split: the next expense is usually similar.
      setTitle("");
      setAmount("");
      // Several-payer amounts never fit the next expense; keep the people, clear the amounts.
      if (payerDraft.mode === "multiple") setPayerDraft((d) => ({ ...d, raw: {} }));
      setShowErrors(false);
      titleRef.current?.focus();
    }
  }

  return (
    <form className="ms-form" onSubmit={handleSubmit} noValidate>
      <div className="ms-expense-grid">
        <Field id={`${uid}-title`} label="What for" error={errors.title} className="ms-e-title">
          <input
            ref={titleRef}
            id={`${uid}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Dinner at the beach"
            maxLength={MAX_TITLE + 10}
            autoComplete="off"
            autoFocus
            aria-invalid={!!errors.title}
          />
        </Field>

        <Field id={`${uid}-amount`} label="Amount" error={errors.amount} className="ms-e-amount">
          <div className="ms-price-group">
            <span className="ms-currency" aria-hidden="true">₹</span>
            <input
              id={`${uid}-amount`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!!errors.amount}
            />
          </div>
        </Field>

        <Field id={`${uid}-paid`} label="Paid by" error={null} className="ms-e-paid">
          <PayerSelect id={`${uid}-paid`} people={people} draft={payerDraft} onChange={setPayerDraft} />
        </Field>

        <Field id={`${uid}-date`} label="Date" error={errors.date} className="ms-e-date">
          <input id={`${uid}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>


      <PayerRows
        people={people}
        amount={amountResult.ok ? amountResult.value : null}
        draft={payerDraft}
        onChange={setPayerDraft}
        error={showErrors && !payerResult.ok ? payerResult.error : null}
      />

      <fieldset className="ms-fieldset">
        <legend>Category</legend>
        <div className="ms-categories">
          {CATEGORIES.map((c) => (
            <motion.button
              key={c.id}
              type="button"
              className={`ms-cat ${category === c.id ? "is-on" : ""}`}
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
              whileTap={{ scale: 0.92 }}
            >
              <span aria-hidden="true">{c.icon}</span> {c.label}
            </motion.button>
          ))}
        </div>
      </fieldset>

      <fieldset className="ms-fieldset">
        <legend>Split equally between</legend>
        <div className="ms-sharers">
          {people.map((p) => {
            const on = sharerIds.has(p.id);
            return (
              <button
                key={p.id}
                type="button"
                className={`ms-chip ms-chip-sm ${on ? "is-on" : ""}`}
                aria-pressed={on}
                onClick={() => handleToggle(p.id)}
              >
                {p.name}
              </button>
            );
          })}
        </div>
        <FieldError error={splitError} />
      </fieldset>

      <div className="ms-form-footer">
        <div className="ms-preview" aria-live="polite">
          {preview}
        </div>
        <div className="ms-form-actions-inline">
          {editing && (
            <button type="button" className="ms-btn ms-btn-ghost" onClick={onCancelEdit}>
              Cancel
            </button>
          )}
          <motion.button type="submit" className="ms-btn ms-btn-primary" whileTap={{ scale: 0.95 }}>
            {editing ? "Save" : "Add expense"}
          </motion.button>
        </div>
      </div>
    </form>
  );
}
