import { useState } from "react";
import { PeoplePanel } from "../../components/PeoplePanel";
import { UndoToast } from "../../components/UndoToast";
import { useConfirmTap, useUndo } from "../../hooks/useUndo";
import { newId } from "../../lib/storage";
import { GroceryForm } from "./components/GroceryForm";
import { GroceryList } from "./components/GroceryList";
import { SplitSummary } from "./components/SplitSummary";
import type { GroceryItem, NewItem } from "./model/types";
import { removeBlockedReason } from "./model/reducer";
import { useGroceryBill } from "./model/useGroceryBill";

export default function GroceriesPage() {
  const { state, dispatch, split, transfers } = useGroceryBill();
  const [editingId, setEditingId] = useState<string | null>(null);
  const undo = useUndo<{ item: GroceryItem; index: number }>();
  const clear = useConfirmTap();

  // The item being edited might have been removed meanwhile; derive rather than store it.
  const editing = state.items.find((i) => i.id === editingId) ?? null;

  function handleSubmit(item: NewItem) {
    if (editing) {
      dispatch({ type: "item/update", id: editing.id, changes: item });
      setEditingId(null);
    } else {
      dispatch({ type: "item/add", id: newId(), item });
    }
  }

  function handleRemove(item: GroceryItem) {
    const index = state.items.findIndex((i) => i.id === item.id);
    dispatch({ type: "item/remove", id: item.id });
    if (editingId === item.id) setEditingId(null);
    undo.offer({ item, index });
  }

  function handleUndo() {
    if (!undo.pending) return;
    dispatch({ type: "item/restore", ...undo.pending });
    undo.dismiss();
  }

  return (
    <main className="ms-page">
      <header className="ms-header">
        <div>
          <h1 className="ms-title">Groceries</h1>
          <p className="ms-muted">Add items, then split the bill fairly, down to the last paisa.</p>
        </div>
        {state.items.length > 0 && (
          <button
            type="button"
            className={`ms-btn ${clear.armed ? "ms-btn-danger" : "ms-btn-ghost"}`}
            onClick={() =>
              clear.tap(() => {
                dispatch({ type: "items/clear" });
                setEditingId(null);
                undo.dismiss();
              })
            }
          >
            {clear.armed ? "Tap again to clear" : "Clear all"}
          </button>
        )}
      </header>

      <div className="ms-layout">
        <div className="ms-col">
          <section className="ms-card">
            <h2 className="ms-card-title">{editing ? `Editing “${editing.name}”` : "Add a grocery item"}</h2>
            {/* key remounts the form so its fields load the item being edited */}
            <GroceryForm
              key={editing?.id ?? "new"}
              editing={editing}
              onSubmit={handleSubmit}
              onCancelEdit={() => setEditingId(null)}
            />
          </section>

          <GroceryList
            items={state.items}
            people={state.people}
            total={split.total}
            editingId={editingId}
            onEdit={(item) => {
              setEditingId(item.id);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onRemove={handleRemove}
            onToggleSharer={(itemId, personId) => dispatch({ type: "item/toggleSharer", itemId, personId })}
          />
        </div>

        <aside className="ms-col">
          <PeoplePanel
            title="Split between"
            people={state.people}
            paidBy={state.paidBy}
            onAdd={(name) => dispatch({ type: "person/add", id: newId(), name })}
            onRemove={(id) => dispatch({ type: "person/remove", id })}
            removeBlockedReason={(id) => removeBlockedReason(state, id)}
            onSetPaidBy={(id) => dispatch({ type: "paidBy/set", id })}
          />
          <SplitSummary
            people={state.people}
            paidBy={state.paidBy}
            split={split}
            transfers={transfers}
            partPayers={state.partPayers}
            onSetPartPayer={(id, amountMinor) => dispatch({ type: "partPayer/set", id, amountMinor })}
            payments={state.payments}
            onRecordPayment={(payment) => dispatch({ type: "payment/add", id: newId(), payment })}
            onRemovePayment={(id) => dispatch({ type: "payment/remove", id })}
          />
        </aside>
      </div>

      <UndoToast message={undo.pending ? `Removed “${undo.pending.item.name}”` : null} onUndo={handleUndo} />
    </main>
  );
}
