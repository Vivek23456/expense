import { MAX_QTY_MILLI, MAX_UNIT_PRICE_MINOR } from "../../../lib/money";
import { parsePayments } from "../../../lib/payments";
import { isPerson, type Person } from "../../../lib/people";
import { isInt, isObj, loadJSON, saveJSON } from "../../../lib/storage";
import { initialState } from "./reducer";
import { UNITS, type BillState, type GroceryItem } from "./types";

export const STORAGE_KEY = "moneysplit.groceries.v1";

function isItem(v: unknown): v is GroceryItem {
  return (
    isObj(v) &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    isInt(v.qtyMilli, 1, MAX_QTY_MILLI) &&
    isInt(v.unitPriceMinor, 0, MAX_UNIT_PRICE_MINOR) &&
    (UNITS as readonly unknown[]).includes(v.unit) &&
    Array.isArray(v.sharedBy) &&
    v.sharedBy.every((s) => typeof s === "string")
  );
}

/** Validates untrusted JSON. Anything malformed is discarded instead of producing wrong totals. */
export function parseState(raw: unknown): BillState {
  if (!isObj(raw) || !Array.isArray(raw.items) || !Array.isArray(raw.people)) return initialState;
  if (!raw.items.every(isItem) || !raw.people.every(isPerson)) return initialState;
  const people = raw.people as Person[];
  const paidBy =
    typeof raw.paidBy === "string" && people.some((p) => p.id === raw.paidBy) ? raw.paidBy : (people[0]?.id ?? null);
  const payments = parsePayments(raw.payments, people);
  if (payments === null) return initialState;
  const partPayers = raw.partPayers === undefined ? {} : raw.partPayers; // older saves have none
  if (
    !isObj(partPayers) ||
    !Object.entries(partPayers).every(
      ([id, v]) => id !== paidBy && people.some((p) => p.id === id) && isInt(v, 1, MAX_UNIT_PRICE_MINOR),
    )
  )
    return initialState;
  return { items: raw.items as GroceryItem[], people, paidBy, partPayers: partPayers as Record<string, number>, payments };
}

export const loadState = () => loadJSON(STORAGE_KEY, parseState, initialState);
export const saveState = (state: BillState) => saveJSON(STORAGE_KEY, state);
