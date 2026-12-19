import { cleanContributions, isPayer, validateContributions } from "../../../lib/payers";
import { addPayment, involvedInPayments, type NewPayment } from "../../../lib/payments";
import { normaliseSharers, validatePersonName } from "../../../lib/people";
import type { Expense, NewExpense, TripState } from "./types";

export type TripAction =
  | { type: "trip/rename"; name: string }
  | { type: "expense/add"; id: string; expense: NewExpense }
  | { type: "expense/update"; id: string; changes: NewExpense }
  | { type: "expense/remove"; id: string }
  | { type: "expense/restore"; expense: Expense; index: number }
  | { type: "expenses/clear" }
  | { type: "payment/add"; id: string; payment: NewPayment }
  | { type: "payment/remove"; id: string }
  | { type: "person/add"; id: string; name: string }
  | { type: "person/remove"; id: string };

export const MAX_TRIP_NAME = 50;
export const initialTrip: TripState = { tripName: "My trip", people: [], expenses: [], payments: [] };

/** A person who paid for something cannot be removed, or that money would vanish from the totals. */
export function removeBlockedReason(state: TripState, personId: string): string | null {
  const name = state.people.find((p) => p.id === personId)?.name ?? "This person";
  const count = state.expenses.filter((e) => isPayer(e.paidBy, personId)).length;
  if (count > 0)
    return `${name} paid for ${count} ${count === 1 ? "expense" : "expenses"}. Delete or reassign ${count === 1 ? "it" : "them"} first.`;
  const pays = involvedInPayments(state.payments, personId);
  if (pays > 0) return `${name} is part of ${pays} recorded ${pays === 1 ? "payment" : "payments"}. Remove ${pays === 1 ? "it" : "them"} first.`;
  return null;
}

/** Ensures the payers add up to the amount and the split list is valid; returns null when the expense can't be stored. */
function sanitise(expense: NewExpense, state: TripState): NewExpense | null {
  const paidBy = cleanContributions(expense.paidBy, state.people);
  if (validateContributions(expense.amountMinor, paidBy, state.people) !== null) return null;
  return {
    ...expense,
    title: expense.title.trim(),
    paidBy,
    splitAmong: normaliseSharers(expense.splitAmong, state.people),
  };
}

export function tripReducer(state: TripState, action: TripAction): TripState {
  switch (action.type) {
    case "trip/rename":
      return { ...state, tripName: action.name.slice(0, MAX_TRIP_NAME) };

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
      // Payments only make sense against expenses, so clearing starts the trip fresh.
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
      return {
        ...state,
        people,
        expenses: state.expenses.map((e) => ({ ...e, splitAmong: normaliseSharers(e.splitAmong, people) })),
      };
    }
  }
}
