import { AnimatePresence, motion } from "motion/react";
import { useId, useRef, useState, type FormEvent } from "react";
import { Field } from "../../../components/Field";
import { formatMoney, formatQuantity, lineCost, minorToInput, parsePrice, parseQuantity } from "../../../lib/money";
import { UNITS, type GroceryItem, type NewItem, type Unit } from "../model/types";

const MAX_ITEM_NAME = 60;

interface Props {
  /** When set, the form edits this item instead of adding a new one. */
  editing: GroceryItem | null;
  onSubmit: (item: NewItem) => void;
  onCancelEdit: () => void;
}

export function GroceryForm({ editing, onSubmit, onCancelEdit }: Props) {
  const uid = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(editing?.name ?? "");
  const [qty, setQty] = useState(editing ? formatQuantity(editing.qtyMilli) : "1");
  const [unit, setUnit] = useState<Unit>(editing?.unit ?? "pc");
  const [price, setPrice] = useState(editing && editing.unitPriceMinor > 0 ? minorToInput(editing.unitPriceMinor) : "");
  const [showErrors, setShowErrors] = useState(false);

  const trimmed = name.trim();
  const nameError = trimmed === "" ? "Enter an item name" : trimmed.length > MAX_ITEM_NAME ? "Name is too long" : null;
  const qtyResult = parseQuantity(qty);
  // Price is optional: leave it blank to jot an item down like a note (counts as ₹0).
  const priceResult = price.trim() === "" ? ({ ok: true, value: 0 } as const) : parsePrice(price);
  const preview = qtyResult.ok && priceResult.ok && priceResult.value > 0 ? lineCost(priceResult.value, qtyResult.value) : null;

  const errors = {
    name: showErrors ? nameError : null,
    qty: showErrors && !qtyResult.ok ? qtyResult.error : null,
    price: showErrors && !priceResult.ok ? priceResult.error : null,
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (nameError || !qtyResult.ok || !priceResult.ok) {
      setShowErrors(true);
      return;
    }
    onSubmit({ name: trimmed, qtyMilli: qtyResult.value, unit, unitPriceMinor: priceResult.value });
    if (!editing) {
      setName("");
      setQty("1");
      setPrice("");
      setShowErrors(false);
      nameRef.current?.focus();
    }
  }

  return (
    <form className={`ms-form ${editing ? "is-editing" : ""}`} onSubmit={handleSubmit} noValidate>
      <div className="ms-form-grid">
        <Field id={`${uid}-name`} label="Item" error={errors.name} className="ms-f-name">
          <input
            ref={nameRef}
            id={`${uid}-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Milk"
            maxLength={MAX_ITEM_NAME + 10}
            autoComplete="off"
            autoFocus
            aria-invalid={!!errors.name}
          />
        </Field>

        <Field id={`${uid}-qty`} label="Qty" error={errors.qty} className="ms-f-qty">
          <div className="ms-qty-group">
            <input
              id={`${uid}-qty`}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!!errors.qty}
            />
            <select aria-label="Unit" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
              {UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
        </Field>

        <Field id={`${uid}-price`} label={`Price / ${unit} (optional)`} error={errors.price} className="ms-f-price">
          <div className="ms-price-group">
            <span className="ms-currency" aria-hidden="true">₹</span>
            <input
              id={`${uid}-price`}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="optional"
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!!errors.price}
            />
          </div>
        </Field>

        <div className="ms-form-actions">
          <motion.button type="submit" className="ms-btn ms-btn-primary" whileTap={{ scale: 0.95 }}>
            {editing ? "Save" : "Add item"}
          </motion.button>
          {editing && (
            <button type="button" className="ms-btn ms-btn-ghost" onClick={onCancelEdit}>
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="ms-preview" aria-live="polite">
        <AnimatePresence initial={false}>
          {preview !== null && (
            <motion.span
              key="preview"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
            >
              {formatQuantity(qtyResult.ok ? qtyResult.value : 0)} {unit} × {formatMoney(priceResult.ok ? priceResult.value : 0)} ={" "}
              <strong>{formatMoney(preview)}</strong>
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </form>
  );
}
