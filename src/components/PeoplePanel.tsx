import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type FormEvent } from "react";
import { MAX_NAME_LENGTH, validatePersonName, type Person } from "../lib/people";
import { FieldError } from "./Field";

interface Props {
  title: string;
  people: Person[];
  onAdd: (name: string) => void;
  onRemove: (id: string) => void;
  /** Return a reason to refuse removing someone (e.g. they paid for something), or null to allow. */
  removeBlockedReason?: (id: string) => string | null;
  /** Single-payer mode (groceries). Omit for calculators where each expense has its own payer. */
  paidBy?: string | null;
  onSetPaidBy?: (id: string) => void;
  placeholder?: string;
}

export function PeoplePanel({
  title,
  people,
  onAdd,
  onRemove,
  removeBlockedReason,
  paidBy,
  onSetPaidBy,
  placeholder = "Add a person, e.g. Rahul",
}: Props) {
  const uid = useId();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    const err = validatePersonName(name, people);
    if (err) {
      setError(err);
      return;
    }
    onAdd(name.trim());
    setName("");
    setError(null);
  }

  function handleRemove(id: string) {
    const blocked = removeBlockedReason?.(id) ?? null;
    if (blocked) {
      setError(blocked);
      return;
    }
    setError(null);
    onRemove(id);
  }

  return (
    <section className="ms-card" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`} className="ms-card-title">
        {title}
      </h2>

      <form className="ms-person-form" onSubmit={handleAdd} noValidate>
        <input
          aria-label="Person's name"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          maxLength={MAX_NAME_LENGTH + 5}
          autoComplete="off"
          aria-invalid={!!error}
        />
        <motion.button type="submit" className="ms-btn ms-btn-primary" whileTap={{ scale: 0.95 }}>
          Add
        </motion.button>
      </form>
      <FieldError error={error} />

      <ul className="ms-people">
        <AnimatePresence initial={false}>
          {people.map((p) => (
            <motion.li
              key={p.id}
              layout
              className={`ms-chip ${p.id === paidBy ? "is-payer" : ""}`}
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ type: "spring", stiffness: 500, damping: 30 }}
            >
              <span>{p.name}</span>
              <button type="button" onClick={() => handleRemove(p.id)} aria-label={`Remove ${p.name}`}>
                ×
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {onSetPaidBy && people.length > 0 && (
        <label className="ms-paid-by">
          <span>Paid by</span>
          <select value={paidBy ?? ""} onChange={(e) => onSetPaidBy(e.target.value)}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </section>
  );
}
