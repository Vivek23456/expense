import { MAX_UNIT_PRICE_MINOR } from "../../../lib/money";
import { parsePayments } from "../../../lib/payments";
import { isPerson, type Person } from "../../../lib/people";
import { isInt, isObj, loadJSON, saveJSON } from "../../../lib/storage";
import { initialTrip, MAX_TRIP_NAME } from "./reducer";
import { CATEGORIES, type Expense, type TripState } from "./types";

const STORAGE_KEY = "moneysplit.trip.v1";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isExpense(v: unknown, people: Person[]): v is Expense {
  return (
    isObj(v) &&
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    isInt(v.amountMinor, 1, MAX_UNIT_PRICE_MINOR) &&
    CATEGORIES.some((c) => c.id === v.category) &&
    typeof v.paidBy === "string" &&
    people.some((p) => p.id === v.paidBy) &&
    Array.isArray(v.splitAmong) &&
    v.splitAmong.every((s) => typeof s === "string") &&
    typeof v.date === "string" &&
    DATE_RE.test(v.date)
  );
}

/** Validates untrusted JSON. Anything malformed is discarded instead of producing wrong totals. */
export function parseTrip(raw: unknown): TripState {
  if (!isObj(raw) || !Array.isArray(raw.people) || !Array.isArray(raw.expenses)) return initialTrip;
  if (!raw.people.every(isPerson)) return initialTrip;
  const people = raw.people as Person[];
  if (!raw.expenses.every((e) => isExpense(e, people))) return initialTrip;
  const payments = parsePayments(raw.payments, people);
  if (payments === null) return initialTrip;
  const tripName = typeof raw.tripName === "string" ? raw.tripName.slice(0, MAX_TRIP_NAME) : initialTrip.tripName;
  return { tripName, people, expenses: raw.expenses as Expense[], payments };
}

export const loadTrip = () => loadJSON(STORAGE_KEY, parseTrip, initialTrip);
export const saveTrip = (state: TripState) => saveJSON(STORAGE_KEY, state);
