import type { Contributions } from "../../../lib/payers";
import type { Payment } from "../../../lib/payments";
import type { Person } from "../../../lib/people";
import type { Split } from "../lib/split";

export type { Person, Split };

export const CATEGORIES = [
  { id: "dining", label: "Dining", icon: "🍽️" },
  { id: "party", label: "Party", icon: "🎉" },
  { id: "rent", label: "Rent", icon: "🏠" },
  { id: "bills", label: "Bills", icon: "💡" },
  { id: "shopping", label: "Shopping", icon: "🛍️" },
  { id: "gifts", label: "Gifts", icon: "🎁" },
  { id: "subscriptions", label: "Subscriptions", icon: "📺" },
  { id: "transport", label: "Transport", icon: "🚌" },
  { id: "other", label: "Other", icon: "📦" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const categoryOf = (id: CategoryId) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[CATEGORIES.length - 1];

export interface Expense {
  id: string;
  title: string;
  amountMinor: number;
  category: CategoryId;
  /** Who paid how much (paise). One or several people; adds up to amountMinor. */
  paidBy: Contributions;
  split: Split;
  /** ISO date, YYYY-MM-DD. */
  date: string;
}

export type NewExpense = Omit<Expense, "id">;

export interface GroupState {
  groupName: string;
  people: Person[];
  expenses: Expense[];
  /** Settle-up payments already made. */
  payments: Payment[];
}
