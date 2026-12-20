import { AnimatePresence, motion } from "motion/react";
import { formatMoney, formatQuantity, lineCost } from "../../../lib/money";
import { sharersOf } from "../lib/split";
import type { GroceryItem, Person } from "../model/types";
import { AnimatedAmount } from "../../../components/AnimatedAmount";

interface Props {
  items: GroceryItem[];
  people: Person[];
  total: number;
  editingId: string | null;
  onEdit: (item: GroceryItem) => void;
  onRemove: (item: GroceryItem) => void;
  onToggleSharer: (itemId: string, personId: string) => void;
}

export function GroceryList({ items, people, total, editingId, onEdit, onRemove, onToggleSharer }: Props) {
  return (
    <section className="ms-card ms-list-card" aria-label="Grocery list">
      <div className="ms-list-head">
        <span>Item</span>
        <span>Cost</span>
      </div>

      <ul className="ms-list">
        <AnimatePresence initial={false}>
          {items.length === 0 && (
            <motion.li
              key="empty"
              className="ms-empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.1 } }}
            >
              <span className="ms-empty-icon" aria-hidden="true">🛒</span>
              No groceries yet. Add your first item above.
            </motion.li>
          )}

          {items.map((item) => (
            <GroceryRow
              key={item.id}
              item={item}
              people={people}
              isEditing={item.id === editingId}
              onEdit={() => onEdit(item)}
              onRemove={() => onRemove(item)}
              onToggleSharer={(pid) => onToggleSharer(item.id, pid)}
            />
          ))}
        </AnimatePresence>
      </ul>

      <motion.div layout="position" className="ms-total-row">
        <span>
          Total <span className="ms-muted">({items.length} {items.length === 1 ? "item" : "items"})</span>
        </span>
        <AnimatedAmount value={total} className="ms-total-amount" />
      </motion.div>
    </section>
  );
}

interface RowProps {
  item: GroceryItem;
  people: Person[];
  isEditing: boolean;
  onEdit: () => void;
  onRemove: () => void;
  onToggleSharer: (personId: string) => void;
}

function GroceryRow({ item, people, isEditing, onEdit, onRemove, onToggleSharer }: RowProps) {
  const cost = lineCost(item.unitPriceMinor, item.qtyMilli);
  const sharerIds = new Set(sharersOf(item, people).map((p) => p.id));

  return (
    <motion.li
      layout
      className={`ms-row ${isEditing ? "is-editing" : ""}`}
      initial={{ opacity: 0, y: -12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: 60, transition: { duration: 0.2 } }}
      transition={{ type: "spring", stiffness: 400, damping: 32 }}
    >
      <div className="ms-row-main">
        <div className="ms-row-name">{item.name}</div>
        <div className="ms-row-meta">
          {formatQuantity(item.qtyMilli)} {item.unit}
          {item.unitPriceMinor > 0 ? <> × {formatMoney(item.unitPriceMinor)}</> : " · no price"}
        </div>

        {people.length >= 2 && (
          <div className="ms-sharers" role="group" aria-label={`Who shares ${item.name}`}>
            {people.map((p) => {
              const on = sharerIds.has(p.id);
              const isLastOn = on && sharerIds.size === 1;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`ms-chip ms-chip-sm ${on ? "is-on" : ""}`}
                  aria-pressed={on}
                  disabled={isLastOn}
                  title={isLastOn ? "At least one person must share this item" : on ? `Remove ${p.name}` : `Add ${p.name}`}
                  onClick={() => onToggleSharer(p.id)}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="ms-row-side">
        <div className="ms-row-cost">{item.unitPriceMinor > 0 ? formatMoney(cost) : "—"}</div>
        <div className="ms-row-actions">
          <button type="button" className="ms-icon-btn" onClick={onEdit} aria-label={`Edit ${item.name}`} title="Edit">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 20h4L19 9l-4-4L4 16v4z" />
            </svg>
          </button>
          <button type="button" className="ms-icon-btn danger" onClick={onRemove} aria-label={`Remove ${item.name}`} title="Remove">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
            </svg>
          </button>
        </div>
      </div>
    </motion.li>
  );
}
