import { motion } from "motion/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Field } from "../../../components/Field";
import { todayISO } from "../../../lib/dates";
import { PayerRows, PayerSelect } from "../../../components/Payers";
import { minorToInput, parsePrice } from "../../../lib/money";
import { draftFrom, readDraft, type PayerDraft } from "../../../lib/payers";
import { toggleSharer, type Person } from "../../../lib/people";
import { resolveSharers } from "../../../lib/settle";
import { parseSplitInput, validateSplit, valueToInput, type Split, type SplitMode } from "../lib/split";
import { CATEGORIES, type CategoryId, type Expense, type NewExpense } from "../model/types";
import { SplitEditor, type RawValues } from "./SplitEditor";

const MAX_TITLE = 60;
const EMPTY_RAW: RawValues = { exact: {}, percent: {}, shares: {} };

function initialRaw(editing: Expense | null): RawValues {
  if (!editing || editing.split.mode === "equal") return EMPTY_RAW;
  const { mode, values } = editing.split;
  return { ...EMPTY_RAW, [mode]: Object.fromEntries(Object.entries(values).map(([id, v]) => [id, valueToInput(mode, v)])) };
}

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
  const [category, setCategory] = useState<CategoryId>(editing?.category ?? "dining");
  const [payerDraft, setPayerDraft] = useState<PayerDraft>(() => draftFrom(editing?.paidBy ?? null, people));
  const [date, setDate] = useState(editing?.date ?? todayISO());
  const [mode, setMode] = useState<SplitMode>(editing?.split.mode ?? "equal");
  const [equalAmong, setEqualAmong] = useState<string[]>(editing?.split.mode === "equal" ? editing.split.among : []);
  const [raw, setRaw] = useState<RawValues>(() => initialRaw(editing));
  const [showErrors, setShowErrors] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const trimmed = title.trim();
  const titleError = trimmed === "" ? "What was it for?" : trimmed.length > MAX_TITLE ? "Title is too long" : null;
  const amountResult = parsePrice(amount);
  const amountMinor = amountResult.ok ? amountResult.value : null;
  const payerResult = readDraft(payerDraft, amountMinor, people);
  const dateError = /^\d{4}-\d{2}-\d{2}$/.test(date) ? null : "Pick a date";

  // Build the split from the form; per-person typos are reported inline by the editor.
  function buildSplit(): Split | null {
    if (mode === "equal") return { mode, among: equalAmong };
    const values: Record<string, number> = {};
    for (const p of people) {
      const r = parseSplitInput(mode, raw[mode][p.id] ?? "");
      if (!r.ok) return null;
      if (r.value > 0) values[p.id] = r.value;
    }
    return { mode, values };
  }
  const split = buildSplit();
  const splitError =
    split === null ? "Fix the highlighted boxes" : amountMinor === null ? null : validateSplit(amountMinor, split, people);

  if (people.length === 0) {
    return <p className="ms-hint">👋 Add the people in your group first (on the right), then log expenses here.</p>;
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (titleError || amountMinor === null || dateError || !payerResult.ok || split === null || splitError) {
      setShowErrors(true);
      return;
    }
    onSubmit({ title: trimmed, amountMinor, category, paidBy: payerResult.contributions, split, date });
    if (!editing) {
      // Keep payer, category, date and split method: the next expense is often similar.
      setTitle("");
      setAmount("");
      if (mode === "exact") setRaw((r) => ({ ...r, exact: {} })); // exact ₹ never fits a new amount
      // Several-payer amounts never fit the next expense; keep the people, clear the amounts.
      if (payerDraft.mode === "multiple") setPayerDraft((d) => ({ ...d, raw: {} }));
      setShowErrors(false);
      titleRef.current?.focus();
    }
  }

  return (
    <form className="ms-form" onSubmit={handleSubmit} noValidate>
      <div className="ms-expense-grid">
        <Field id={`${uid}-title`} label="What for" error={showErrors ? titleError : null} className="ms-e-title">
          <input
            ref={titleRef}
            id={`${uid}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Birthday cake"
            maxLength={MAX_TITLE + 10}
            autoComplete="off"
            autoFocus
            aria-invalid={showErrors && !!titleError}
          />
        </Field>

        <Field
          id={`${uid}-amount`}
          label="Amount"
          error={showErrors && !amountResult.ok ? amountResult.error : null}
          className="ms-e-amount"
        >
          <div className="ms-price-group">
            <span className="ms-currency" aria-hidden="true">₹</span>
            <input
              id={`${uid}-amount`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={showErrors && !amountResult.ok}
            />
          </div>
        </Field>

        <Field id={`${uid}-paid`} label="Paid by" error={null} className="ms-e-paid">
          <PayerSelect id={`${uid}-paid`} people={people} draft={payerDraft} onChange={setPayerDraft} />
        </Field>

        <Field id={`${uid}-date`} label="Date" error={showErrors ? dateError : null} className="ms-e-date">
          <input id={`${uid}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>


      <PayerRows
        people={people}
        amount={amountMinor}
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

      <SplitEditor
        people={people}
        amount={amountMinor}
        mode={mode}
        onModeChange={(m) => {
          setMode(m);
          setToggleError(null);
        }}
        equalIds={new Set(resolveSharers(equalAmong, people).map((p) => p.id))}
        onToggleEqual={(id) => {
          const next = toggleSharer(equalAmong, id, people);
          if (next === null) return setToggleError("At least one person must share the expense");
          setToggleError(null);
          setEqualAmong(next);
        }}
        raw={raw}
        onRawChange={(m, id, v) => setRaw((r) => ({ ...r, [m]: { ...r[m], [id]: v } }))}
        onFill={(m, values) => setRaw((r) => ({ ...r, [m]: values }))}
        error={toggleError ?? (showErrors ? splitError : null)}
      />

      <div className="ms-form-footer">
        <span />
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
