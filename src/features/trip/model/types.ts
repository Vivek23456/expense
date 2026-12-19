import type { Contributions } from "../../../lib/payers";
import type { Payment } from "../../../lib/payments";
import type { Person } from "../../../lib/people";

export type { Person };

export const CATEGORIES = [
  { id: "food", label: "Food", icon: "🍽️" },
  { id: "stay", label: "Stay", icon: "🏨" },
  { id: "travel", label: "Travel", icon: "🚕" },
  { id: "fuel", label: "Fuel", icon: "⛽" },
  { id: "tickets", label: "Tickets", icon: "🎟️" },
  { id: "shopping", label: "Shopping", icon: "🛍️" },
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
  /** Person ids sharing this expense. EMPTY means "everyone". */
  splitAmong: string[];
  /** ISO date, YYYY-MM-DD. */
  date: string;
}

export type NewExpense = Omit<Expense, "id">;

export interface TripState {
  tripName: string;
  people: Person[];
  expenses: Expense[];
  /** Settle-up payments already made. */
  payments: Payment[];
}
