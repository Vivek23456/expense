import { useState } from "react";
import { ExpenseRows } from "../../components/ExpenseRows";
import { LedgerSummary } from "../../components/LedgerSummary";
import { PeoplePanel } from "../../components/PeoplePanel";
import { UndoToast } from "../../components/UndoToast";
import { useConfirmTap, useUndo } from "../../hooks/useUndo";
import { formatShortDate } from "../../lib/dates";
import { newId } from "../../lib/storage";
import { ExpenseForm } from "./components/ExpenseForm";
import { describeSplit } from "./lib/split";
import { DEFAULT_GROUP_NAME, MAX_GROUP_NAME, removeBlockedReason } from "./model/reducer";
import { CATEGORIES, categoryOf, type Expense, type NewExpense } from "./model/types";
import { useExpenseGroup } from "./model/useExpenseGroup";

export default function ExpensesPage() {
  const { state, dispatch, ledger } = useExpenseGroup();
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

  function handleRemove(id: string) {
    const index = state.expenses.findIndex((e) => e.id === id);
    if (index < 0) return;
    const expense = state.expenses[index];
    dispatch({ type: "expense/remove", id });
    if (editingId === id) setEditingId(null);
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
            aria-label="Group name"
            value={state.groupName}
            maxLength={MAX_GROUP_NAME}
            onChange={(e) => dispatch({ type: "group/rename", name: e.target.value })}
            onBlur={(e) => {
              if (e.target.value.trim() === "") dispatch({ type: "group/rename", name: DEFAULT_GROUP_NAME });
            }}
          />
          <p className="ms-muted">Rent, parties, gifts, shopping: split any expense equally, by exact amounts, by % or by shares.</p>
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
              return {
                id: e.id,
                title: e.title,
                amountMinor: e.amountMinor,
                icon: cat.icon,
                iconLabel: cat.label,
                meta: `${nameOf(e.paidBy)} paid · ${describeSplit(e.split, state.people)} · ${formatShortDate(e.date)}`,
              };
            })}
            total={ledger.total}
            editingId={editingId}
            totalLabel="Total"
            emptyIcon="🧾"
            emptyText="No expenses yet. Log the first one above."
            onEdit={(id) => {
              setEditingId(id);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onRemove={handleRemove}
          />
        </div>

        <aside className="ms-col">
          <PeoplePanel
            title="People in this group"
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
            noPeopleText="Add the people sharing these expenses to start splitting."
          />
        </aside>
      </div>

      <UndoToast message={undo.pending ? `Removed “${undo.pending.expense.title}”` : null} onUndo={handleUndo} />
    </main>
  );
}
