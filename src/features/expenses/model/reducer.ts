import { cleanContributions, isPayer, validateContributions } from "../../../lib/payers";
import { addPayment, involvedInPayments, type NewPayment } from "../../../lib/payments";
import { validatePersonName } from "../../../lib/people";
import { cleanSplit, hasCustomPart, validateSplit } from "../lib/split";
import type { Expense, GroupState, NewExpense } from "./types";

export type GroupAction =
  | { type: "group/rename"; name: string }
  | { type: "expense/add"; id: string; expense: NewExpense }
  | { type: "expense/update"; id: string; changes: NewExpense }
  | { type: "expense/remove"; id: string }
  | { type: "expense/restore"; expense: Expense; index: number }
  | { type: "expenses/clear" }
  | { type: "payment/add"; id: string; payment: NewPayment }
  | { type: "payment/remove"; id: string }
  | { type: "person/add"; id: string; name: string }
  | { type: "person/remove"; id: string };

export const MAX_GROUP_NAME = 50;
export const DEFAULT_GROUP_NAME = "Shared expenses";
export const initialGroup: GroupState = { groupName: DEFAULT_GROUP_NAME, people: [], expenses: [], payments: [] };

/**
 * Removing someone who paid, or who has a custom amount / % / shares in an expense,
 * would change other people's totals behind their back, so it's refused.
 */
export function removeBlockedReason(state: GroupState, personId: string): string | null {
  const name = state.people.find((p) => p.id === personId)?.name ?? "This person";
  const paid = state.expenses.filter((e) => isPayer(e.paidBy, personId)).length;
  if (paid > 0) return `${name} paid for ${paid} ${paid === 1 ? "expense" : "expenses"}. Delete or reassign first.`;
  const custom = state.expenses.filter((e) => hasCustomPart(e.split, personId)).length;
  if (custom > 0)
    return `${name} has a custom share in ${custom} ${custom === 1 ? "expense" : "expenses"}. Edit ${custom === 1 ? "it" : "them"} first.`;
  const pays = involvedInPayments(state.payments, personId);
  if (pays > 0) return `${name} is part of ${pays} recorded ${pays === 1 ? "payment" : "payments"}. Remove ${pays === 1 ? "it" : "them"} first.`;
  return null;
}

/** Payers and the split must both add up exactly; otherwise the expense is rejected. */
function sanitise(expense: NewExpense, state: GroupState): NewExpense | null {
  const paidBy = cleanContributions(expense.paidBy, state.people);
  if (validateContributions(expense.amountMinor, paidBy, state.people) !== null) return null;
  const split = cleanSplit(expense.split, state.people);
  if (validateSplit(expense.amountMinor, split, state.people) !== null) return null;
  return { ...expense, title: expense.title.trim(), paidBy, split };
}

export function groupReducer(state: GroupState, action: GroupAction): GroupState {
  switch (action.type) {
    case "group/rename":
      return { ...state, groupName: action.name.slice(0, MAX_GROUP_NAME) };

    case "expense/add": {
      const expense = sanitise(action.expense, state);
      return expense ? { ...state, expenses: [...state.expenses, { ...expense, id: action.id }] } : state;
    }

    case "expense/update": {
      const changes = sanitise(action.changes, state);
      if (!changes) return state;
      return { ...state, expenses: state.expenses.map((e) => (e.id === action.id ? { ...changes, id: e.id } : e)) };
    }

    case "expense/remove":
      return { ...state, expenses: state.expenses.filter((e) => e.id !== action.id) };

    case "expense/restore": {
      if (state.expenses.some((e) => e.id === action.expense.id)) return state;
      const expense = sanitise(action.expense, state);
      if (!expense) return state;
      const expenses = [...state.expenses];
      expenses.splice(Math.min(Math.max(action.index, 0), expenses.length), 0, { ...expense, id: action.expense.id });
      return { ...state, expenses };
    }

    case "expenses/clear":
      // Payments only make sense against expenses, so clearing starts fresh.
      return { ...state, expenses: [], payments: [] };

    case "payment/add":
      return { ...state, payments: addPayment(state.payments, action.id, action.payment, state.people) };

    case "payment/remove":
      return { ...state, payments: state.payments.filter((p) => p.id !== action.id) };

    case "person/add":
      if (validatePersonName(action.name, state.people) !== null) return state;
      return { ...state, people: [...state.people, { id: action.id, name: action.name.trim() }] };

    case "person/remove": {
      if (removeBlockedReason(state, action.id) !== null) return state;
      const people = state.people.filter((p) => p.id !== action.id);
      return { ...state, people, expenses: state.expenses.map((e) => ({ ...e, split: cleanSplit(e.split, people) })) };
    }
  }
}
