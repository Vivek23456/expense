import { MAX_UNIT_PRICE_MINOR } from "../../../lib/money";
import { validateContributions, type Contributions } from "../../../lib/payers";
import { parsePayments } from "../../../lib/payments";
import { isPerson, type Person } from "../../../lib/people";
import { isInt, isObj, loadJSON, saveJSON } from "../../../lib/storage";
import { validateSplit, type Split } from "../lib/split";
import { DEFAULT_GROUP_NAME, initialGroup, MAX_GROUP_NAME } from "./reducer";
import { CATEGORIES, type Expense, type GroupState } from "./types";

export const STORAGE_KEY = "moneysplit.expenses.v1";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isSplit(v: unknown): v is Split {
  if (!isObj(v)) return false;
  if (v.mode === "equal") return Array.isArray(v.among) && v.among.every((s) => typeof s === "string");
  return (
    (v.mode === "exact" || v.mode === "percent" || v.mode === "shares") &&
    isObj(v.values) &&
    Object.values(v.values).every((n) => isInt(n, 0, MAX_UNIT_PRICE_MINOR))
  );
}

function isExpense(v: unknown, people: Person[]): v is Expense {
  return (
    isObj(v) &&
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    isInt(v.amountMinor, 1, MAX_UNIT_PRICE_MINOR) &&
    CATEGORIES.some((c) => c.id === v.category) &&
    isObj(v.paidBy) &&
    validateContributions(v.amountMinor as number, v.paidBy as Contributions, people) === null &&
    isSplit(v.split) &&
    validateSplit(v.amountMinor as number, v.split, people) === null &&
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

/** Validates untrusted JSON, including that every split still adds up. */
export function parseGroup(raw: unknown): GroupState {
  if (!isObj(raw) || !Array.isArray(raw.people) || !Array.isArray(raw.expenses)) return initialGroup;
  if (!raw.people.every(isPerson)) return initialGroup;
  const people = raw.people as Person[];
  const expenses = raw.expenses.map(migrateExpense);
  if (!expenses.every((e) => isExpense(e, people))) return initialGroup;
  const groupName = typeof raw.groupName === "string" ? raw.groupName.slice(0, MAX_GROUP_NAME) : DEFAULT_GROUP_NAME;
  const payments = parsePayments(raw.payments, people);
  if (payments === null) return initialGroup;
  return { groupName, people, expenses: expenses as Expense[], payments };
}

export const loadGroup = () => loadJSON(STORAGE_KEY, parseGroup, initialGroup);
export const saveGroup = (state: GroupState) => saveJSON(STORAGE_KEY, state);
