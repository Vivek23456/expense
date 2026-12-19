import { AnimatePresence, motion } from "motion/react";
import { useId } from "react";
import { formatMoney } from "../../../lib/money";
import type { Person } from "../../../lib/people";
import { splitByWeights } from "../../../lib/settle";
import {
  evenValues,
  FULL_PERCENT,
  formatPercent,
  parseSplitInput,
  SPLIT_MODES,
  valueToInput,
  type SplitMode,
  type WeightedMode,
} from "../lib/split";

export type RawValues = Record<WeightedMode, Record<string, string>>;

interface Props {
  people: Person[];
  /** Parsed expense amount in paise, or null while the amount box is empty/invalid. */
  amount: number | null;
  mode: SplitMode;
  onModeChange: (mode: SplitMode) => void;
  /** "Equally" selection: person ids, empty = everyone. */
  equalIds: Set<string>;
  onToggleEqual: (personId: string) => void;
  raw: RawValues;
  onRawChange: (mode: WeightedMode, personId: string, value: string) => void;
  onFill: (mode: WeightedMode, values: Record<string, string>) => void;
  error: string | null;
}

const SUFFIX: Record<WeightedMode, string> = { exact: "₹", percent: "%", shares: "×" };

export function SplitEditor(props: Props) {
  const { people, amount, mode, raw } = props;
  const uid = useId();

  return (
    <fieldset className="ms-fieldset">
      <legend>Split</legend>

      <div className="ms-segmented" role="radiogroup" aria-label="How to split">
        {SPLIT_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={mode === m.id}
            className={mode === m.id ? "is-on" : ""}
            onClick={() => props.onModeChange(m.id)}
            title={m.hint}
          >
            {mode === m.id && (
              <motion.span
                layoutId={`${uid}-seg`}
                className="ms-segmented-pill"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="ms-segmented-label">{m.label}</span>
          </button>
        ))}
      </div>
      <p className="ms-muted ms-seg-hint">{SPLIT_MODES.find((m) => m.id === mode)?.hint}</p>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.15 }}
        >
          {mode === "equal" ? (
            <div className="ms-sharers">
              {people.map((p) => {
                const on = props.equalIds.has(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`ms-chip ms-chip-sm ${on ? "is-on" : ""}`}
                    aria-pressed={on}
                    onClick={() => props.onToggleEqual(p.id)}
                  >
                    {p.name}
                  </button>
                );
              })}
            </div>
          ) : (
            <WeightedRows {...props} mode={mode} raw={raw[mode]} amount={amount} />
          )}
        </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {props.error && (
          <motion.p
            className="ms-error"
            role="alert"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
          >
            {props.error}
          </motion.p>
        )}
      </AnimatePresence>
    </fieldset>
  );
}

function WeightedRows({
  people,
  amount,
  mode,
  raw,
  onRawChange,
  onFill,
}: Pick<Props, "people" | "amount" | "onRawChange" | "onFill"> & { mode: WeightedMode; raw: Record<string, string> }) {
  const parsed = people.map((p) => ({ person: p, result: parseSplitInput(mode, raw[p.id] ?? "") }));
  const values = parsed.map(({ result }) => (result.ok ? result.value : 0));
  const allOk = parsed.every(({ result }) => result.ok);
  const sumValues = values.reduce((a, b) => a + b, 0);

  // Live rupee preview for % and shares (only when the numbers are complete and valid).
  let previews: (number | null)[] = people.map(() => null);
  if (allOk && amount !== null && sumValues > 0) {
    if (mode === "exact") previews = values.map((v) => (v > 0 ? v : null));
    else if (mode === "shares" || sumValues === FULL_PERCENT) {
      const parts = splitByWeights(amount, values);
      previews = parts.map((v, i) => (values[i] > 0 ? v : null));
    }
  }

  const target = mode === "exact" ? amount : mode === "percent" ? FULL_PERCENT : null;
  const status =
    target === null
      ? sumValues > 0
        ? { ok: true, text: `${sumValues} ${sumValues === 1 ? "share" : "shares"} in total` }
        : { ok: false, text: "Give people shares, e.g. 2 for a couple, 1 each otherwise" }
      : sumValues === target
        ? { ok: true, text: mode === "exact" ? "Adds up to the total ✓" : "100% ✓" }
        : mode === "exact"
          ? sumValues < target
            ? { ok: false, text: `${formatMoney(target - sumValues)} left to assign` }
            : { ok: false, text: `${formatMoney(sumValues - target)} over the total` }
          : { ok: false, text: `${formatPercent(sumValues)}% of 100%` };

  function fillEvenly() {
    const ids = people.map((p) => p.id);
    const even = evenValues(mode, amount ?? 0, ids);
    onFill(mode, Object.fromEntries(ids.map((id) => [id, valueToInput(mode, even[id] ?? 0)])));
  }

  return (
    <div className="ms-weights">
      {parsed.map(({ person, result }, i) => (
        <div key={person.id} className="ms-weight-row">
          <label htmlFor={`w-${mode}-${person.id}`}>{person.name}</label>
          <div className="ms-weight-input">
            {mode === "exact" && <span className="ms-currency" aria-hidden="true">₹</span>}
            <input
              id={`w-${mode}-${person.id}`}
              value={raw[person.id] ?? ""}
              onChange={(e) => onRawChange(mode, person.id, e.target.value)}
              inputMode={mode === "shares" ? "numeric" : "decimal"}
              placeholder="0"
              autoComplete="off"
              aria-invalid={!result.ok}
              className={mode === "exact" ? "has-prefix" : ""}
            />
            {mode !== "exact" && <span className="ms-suffix" aria-hidden="true">{SUFFIX[mode]}</span>}
          </div>
          <span className="ms-weight-preview">
            {!result.ok ? <span className="ms-error-inline">{result.error}</span> : previews[i] !== null ? formatMoney(previews[i]!) : "—"}
          </span>
        </div>
      ))}

      <div className="ms-weight-footer">
        <motion.span
          key={status.text}
          className={status.ok ? "ms-status-ok" : "ms-status-warn"}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          aria-live="polite"
        >
          {status.text}
        </motion.span>
        <button
          type="button"
          className="ms-link-btn"
          onClick={fillEvenly}
          disabled={mode === "exact" && amount === null}
          title={mode === "exact" && amount === null ? "Enter the amount first" : undefined}
        >
          Fill evenly
        </button>
      </div>
    </div>
  );
}
