import { useState } from "react";
import { PeoplePanel } from "../../components/PeoplePanel";
import { UndoToast } from "../../components/UndoToast";
import { useConfirmTap, useUndo } from "../../hooks/useUndo";
import { newId } from "../../lib/storage";
import { ExpenseForm } from "./components/ExpenseForm";
import { ExpenseRows } from "../../components/ExpenseRows";
import { LedgerSummary } from "../../components/LedgerSummary";
import { formatShortDate } from "../../lib/dates";
import { resolveSharers } from "../../lib/settle";
import { MAX_TRIP_NAME, removeBlockedReason } from "./model/reducer";
import { CATEGORIES, categoryOf, type Expense, type NewExpense } from "./model/types";
import { useTrip } from "./model/useTrip";

export default function TripPage() {
  const { state, dispatch, ledger } = useTrip();
  const [editingId, setEditingId] = useState<string | null>(null);
  const undo = useUndo<{ expense: Expense; index: number }>();
  const clear = useConfirmTap();

  const editing = state.expenses.find((e) => e.id === editingId) ?? null;
  const nameOf = (id: string) => state.people.find((p) => p.id === id)?.name ?? "Someone";

  function handleSubmit(expense: NewExpense) {
    if (editing) {
      dispatch({ type: "expense/update", id: editing.id, changes: expense });
      setEditingId(null);
    } else {
      dispatch({ type: "expense/add", id: newId(), expense });
    }
  }

  function handleRemove(expense: Expense) {
    const index = state.expenses.findIndex((e) => e.id === expense.id);
    dispatch({ type: "expense/remove", id: expense.id });
    if (editingId === expense.id) setEditingId(null);
    undo.offer({ expense, index });
  }

  function handleUndo() {
    if (!undo.pending) return;
    dispatch({ type: "expense/restore", ...undo.pending });
    undo.dismiss();
  }

  return (
    <main className="ms-page">
      <header className="ms-header">
        <div className="ms-header-text">
          <input
            className="ms-title ms-title-input"
            aria-label="Trip name"
            value={state.tripName}
            maxLength={MAX_TRIP_NAME}
            onChange={(e) => dispatch({ type: "trip/rename", name: e.target.value })}
            onBlur={(e) => {
              if (e.target.value.trim() === "") dispatch({ type: "trip/rename", name: "My trip" });
            }}
          />
          <p className="ms-muted">Log who paid for what. We'll work out the fewest payments to settle up.</p>
        </div>
        {state.expenses.length > 0 && (
          <button
            type="button"
            className={`ms-btn ${clear.armed ? "ms-btn-danger" : "ms-btn-ghost"}`}
            onClick={() =>
              clear.tap(() => {
                dispatch({ type: "expenses/clear" });
                setEditingId(null);
                undo.dismiss();
              })
            }
          >
            {clear.armed ? "Tap again to clear" : "Clear expenses"}
          </button>
        )}
      </header>

      <div className="ms-layout">
        <div className="ms-col">
          <section className="ms-card">
            <h2 className="ms-card-title">{editing ? `Editing “${editing.title}”` : "Add an expense"}</h2>
            <ExpenseForm
              key={editing?.id ?? "new"}
              people={state.people}
              editing={editing}
              onSubmit={handleSubmit}
              onCancelEdit={() => setEditingId(null)}
            />
          </section>

          <ExpenseRows
            rows={state.expenses.map((e) => {
              const cat = categoryOf(e.category);
              const sharers = resolveSharers(e.splitAmong, state.people);
              const split =
                e.splitAmong.length === 0
                  ? "split with everyone"
                  : sharers.length === 1
                    ? `for ${sharers[0].name}`
                    : `split ${sharers.length} ways`;
              return {
                id: e.id,
                title: e.title,
                amountMinor: e.amountMinor,
                icon: cat.icon,
                iconLabel: cat.label,
                meta: `${nameOf(e.paidBy)} paid · ${split} · ${formatShortDate(e.date)}`,
              };
            })}
            total={ledger.total}
            editingId={editingId}
            totalLabel="Trip total"
            emptyIcon="🧳"
            emptyText="No expenses yet. Log the first one above."
            onEdit={(id) => {
              setEditingId(id);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onRemove={(id) => {
              const e = state.expenses.find((x) => x.id === id);
              if (e) handleRemove(e);
            }}
          />
        </div>

        <aside className="ms-col">
          <PeoplePanel
            title="Who's on the trip"
            people={state.people}
            onAdd={(name) => dispatch({ type: "person/add", id: newId(), name })}
            onRemove={(id) => dispatch({ type: "person/remove", id })}
            removeBlockedReason={(id) => removeBlockedReason(state, id)}
          />
          <LedgerSummary
            people={state.people}
            ledger={ledger}
            categories={CATEGORIES}
            payments={state.payments}
            onRecordPayment={(payment) => dispatch({ type: "payment/add", id: newId(), payment })}
            onRemovePayment={(id) => dispatch({ type: "payment/remove", id })}
            noPeopleText="Add everyone on the trip to start splitting."
          />
        </aside>
      </div>

      <UndoToast message={undo.pending ? `Removed “${undo.pending.expense.title}”` : null} onUndo={handleUndo} />
    </main>
  );
}
