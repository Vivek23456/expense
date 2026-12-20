import { MAX_UNIT_PRICE_MINOR } from "../../../lib/money";
import { validateContributions, type Contributions } from "../../../lib/payers";
import { parsePayments } from "../../../lib/payments";
import { isPerson, type Person } from "../../../lib/people";
import { isInt, isObj, loadJSON, saveJSON } from "../../../lib/storage";
import { initialTrip, MAX_TRIP_NAME } from "./reducer";
import { CATEGORIES, type Expense, type TripState } from "./types";

export const STORAGE_KEY = "moneysplit.trip.v1";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isExpense(v: unknown, people: Person[]): v is Expense {
  return (
    isObj(v) &&
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    isInt(v.amountMinor, 1, MAX_UNIT_PRICE_MINOR) &&
    CATEGORIES.some((c) => c.id === v.category) &&
    isObj(v.paidBy) &&
    validateContributions(v.amountMinor as number, v.paidBy as Contributions, people) === null &&
    Array.isArray(v.splitAmong) &&
    v.splitAmong.every((s) => typeof s === "string") &&
    typeof v.date === "string" &&
    DATE_RE.test(v.date)
  );
}

/** Older saves stored a single payer id; convert it to { id: fullAmount }. */
function migrateExpense(e: unknown): unknown {
  if (isObj(e) && typeof e.paidBy === "string" && typeof e.amountMinor === "number") {
    return { ...e, paidBy: { [e.paidBy]: e.amountMinor } };
  }
  return e;
}

/** Validates untrusted JSON. Anything malformed is discarded instead of producing wrong totals. */
export function parseTrip(raw: unknown): TripState {
  if (!isObj(raw) || !Array.isArray(raw.people) || !Array.isArray(raw.expenses)) return initialTrip;
  if (!raw.people.every(isPerson)) return initialTrip;
  const people = raw.people as Person[];
  const expenses = raw.expenses.map(migrateExpense);
  if (!expenses.every((e) => isExpense(e, people))) return initialTrip;
  const payments = parsePayments(raw.payments, people);
  if (payments === null) return initialTrip;
  const tripName = typeof raw.tripName === "string" ? raw.tripName.slice(0, MAX_TRIP_NAME) : initialTrip.tripName;
  return { tripName, people, expenses: expenses as Expense[], payments };
}

export const loadTrip = () => loadJSON(STORAGE_KEY, parseTrip, initialTrip);
export const saveTrip = (state: TripState) => saveJSON(STORAGE_KEY, state);
