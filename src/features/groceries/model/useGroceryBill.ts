import { useEffect, useMemo, useReducer } from "react";
import { applyPayments } from "../../../lib/payments";
import { settleUp } from "../../../lib/settle";
import { computeBalances, computeSplit } from "../lib/split";
import { billReducer } from "./reducer";
import { loadState, saveState } from "./storage";

/** Single source of truth for the grocery bill + every derived number the UI shows. */
export function useGroceryBill() {
  const [state, dispatch] = useReducer(billReducer, undefined, loadState);

  useEffect(() => saveState(state), [state]);

  const derived = useMemo(() => {
    const split = computeSplit(state.items, state.people);
    // Recorded payments reduce what is still owed.
    const balances = applyPayments(computeBalances(split, state.paidBy, state.partPayers), state.payments);
    return { split, transfers: settleUp(balances) };
  }, [state]);

  return { state, dispatch, ...derived };
}
