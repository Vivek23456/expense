import { useEffect, useMemo, useReducer } from "react";
import { computeLedger } from "../lib/ledger";
import { tripReducer } from "./reducer";
import { loadTrip, saveTrip } from "./storage";

/** Single source of truth for the trip + every derived number the UI shows. */
export function useTrip() {
  const [state, dispatch] = useReducer(tripReducer, undefined, loadTrip);

  useEffect(() => saveTrip(state), [state]);

  const ledger = useMemo(
    () => computeLedger(state.expenses, state.people, state.payments),
    [state.expenses, state.people, state.payments],
  );

  return { state, dispatch, ledger };
}
