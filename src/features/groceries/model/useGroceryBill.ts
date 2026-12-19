import { useEffect, useMemo, useReducer } from "react";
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
    const balances = computeBalances(split, state.paidBy);
    return { split, transfers: settleUp(balances) };
  }, [state]);

  return { state, dispatch, ...derived };
}
