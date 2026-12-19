import { useEffect, useMemo, useReducer } from "react";
import { buildLedger } from "../../../lib/ledger";
import { computeParts } from "../lib/split";
import { groupReducer } from "./reducer";
import { loadGroup, saveGroup } from "./storage";

/** Single source of truth for the group + every derived number the UI shows. */
export function useExpenseGroup() {
  const [state, dispatch] = useReducer(groupReducer, undefined, loadGroup);

  useEffect(() => saveGroup(state), [state]);

  const ledger = useMemo(
    () =>
      buildLedger(
        state.expenses.map((e, index) => ({
          amountMinor: e.amountMinor,
          paidBy: e.paidBy,
          category: e.category,
          parts: computeParts(e.amountMinor, e.split, state.people, index),
        })),
        state.people,
        state.payments,
      ),
    [state.expenses, state.people, state.payments],
  );

  return { state, dispatch, ledger };
}
