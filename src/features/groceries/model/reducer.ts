import { MAX_UNIT_PRICE_MINOR } from "../../../lib/money";
import { addPayment, involvedInPayments, type NewPayment } from "../../../lib/payments";
import { normaliseSharers, toggleSharer, validatePersonName } from "../../../lib/people";
import type { BillState, GroceryItem, NewItem } from "./types";

export type BillAction =
  | { type: "item/add"; item: NewItem; id: string }
  | { type: "item/update"; id: string; changes: NewItem }
  | { type: "item/remove"; id: string }
  | { type: "item/restore"; item: GroceryItem; index: number }
  | { type: "item/toggleSharer"; itemId: string; personId: string }
  | { type: "items/clear" }
  | { type: "payment/add"; id: string; payment: NewPayment }
  | { type: "payment/remove"; id: string }
  | { type: "person/add"; id: string; name: string }
  | { type: "person/remove"; id: string }
  | { type: "paidBy/set"; id: string | null }
  /** amountMinor 0 removes that person as a part-payer. */
  | { type: "partPayer/set"; id: string; amountMinor: number };

export const initialState: BillState = { items: [], people: [], paidBy: null, partPayers: {}, payments: [] };

/** Someone who paid part of the bill or is in a recorded payment can't be removed, or that money would vanish. */
export function removeBlockedReason(state: BillState, personId: string): string | null {
  const name = state.people.find((p) => p.id === personId)?.name ?? "This person";
  if ((state.partPayers[personId] ?? 0) > 0) return `${name} paid part of the bill. Remove that first.`;
  const pays = involvedInPayments(state.payments, personId);
  if (pays === 0) return null;
  return `${name} is part of ${pays} recorded ${pays === 1 ? "payment" : "payments"}. Remove ${pays === 1 ? "it" : "them"} first.`;
}

function withoutKey(record: Record<string, number>, key: string | null): Record<string, number> {
  const copy = { ...record };
  if (key !== null) delete copy[key];
  return copy;
}

export function billReducer(state: BillState, action: BillAction): BillState {
  switch (action.type) {
    case "item/add":
      return {
        ...state,
        items: [...state.items, { ...action.item, name: action.item.name.trim(), id: action.id, sharedBy: [] }],
      };

    case "item/update":
      return {
        ...state,
        items: state.items.map((i) =>
          i.id === action.id ? { ...i, ...action.changes, name: action.changes.name.trim() } : i,
        ),
      };

    case "item/remove":
      return { ...state, items: state.items.filter((i) => i.id !== action.id) };

    case "item/restore": {
      if (state.items.some((i) => i.id === action.item.id)) return state;
      const items = [...state.items];
      items.splice(Math.min(Math.max(action.index, 0), items.length), 0, {
        ...action.item,
        sharedBy: normaliseSharers(action.item.sharedBy, state.people),
      });
      return { ...state, items };
    }

    case "item/toggleSharer":
      return {
        ...state,
        items: state.items.map((item) => {
          if (item.id !== action.itemId) return item;
          // null = would leave nobody sharing the item: ignore.
          const next = toggleSharer(item.sharedBy, action.personId, state.people);
          return next === null ? item : { ...item, sharedBy: next };
        }),
      };

    case "items/clear":
      // Payments only make sense against the bill, so clearing starts fresh.
      return { ...state, items: [], payments: [], partPayers: {} };

    case "payment/add":
      return { ...state, payments: addPayment(state.payments, action.id, action.payment, state.people) };

    case "payment/remove":
      return { ...state, payments: state.payments.filter((p) => p.id !== action.id) };

    case "person/add": {
      if (validatePersonName(action.name, state.people) !== null) return state;
      const people = [...state.people, { id: action.id, name: action.name.trim() }];
      // Items shared by "everyone" include the new person; items with a specific
      // selection keep that selection. The first person added becomes the payer.
      return { ...state, people, paidBy: state.paidBy ?? action.id };
    }

    case "person/remove": {
      if (removeBlockedReason(state, action.id) !== null) return state;
      const people = state.people.filter((p) => p.id !== action.id);
      const newPaidBy = state.paidBy === action.id ? (people[0]?.id ?? null) : state.paidBy;
      return {
        ...state,
        people,
        items: state.items.map((i) => ({ ...i, sharedBy: normaliseSharers(i.sharedBy, people) })),
        paidBy: newPaidBy,
        partPayers: withoutKey(state.partPayers, newPaidBy),
      };
    }

    case "paidBy/set":
      // The main payer covers "the rest", so they can't also be a part-payer.
      return { ...state, paidBy: action.id, partPayers: withoutKey(state.partPayers, action.id) };

    case "partPayer/set": {
      const valid =
        action.id !== state.paidBy &&
        state.people.some((p) => p.id === action.id) &&
        Number.isSafeInteger(action.amountMinor) &&
        action.amountMinor >= 0 &&
        action.amountMinor <= MAX_UNIT_PRICE_MINOR;
      if (!valid) return state;
      const partPayers = withoutKey(state.partPayers, action.id);
      if (action.amountMinor > 0) partPayers[action.id] = action.amountMinor;
      return { ...state, partPayers };
    }
  }
}
