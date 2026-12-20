import type { Payment } from "../../../lib/payments";
import type { Person } from "../../../lib/people";

export type { Person };

export const UNITS = ["pc", "kg", "g", "L", "ml", "pack", "dozen"] as const;
export type Unit = (typeof UNITS)[number];

export interface GroceryItem {
  id: string;
  name: string;
  /** Quantity in thousandths of a unit (1.5 kg → 1500). */
  qtyMilli: number;
  unit: Unit;
  /** Price per unit in paise; 0 when the price was left blank. */
  unitPriceMinor: number;
  /** Person ids sharing this item. EMPTY means "everyone" (so new people are included automatically). */
  sharedBy: string[];
}

export interface BillState {
  items: GroceryItem[];
  people: Person[];
  /** Person id of whoever paid the grocery bill. */
  paidBy: string | null;
  /**
   * Other people who paid PART of the bill (paise). The main payer (paidBy)
   * covers whatever is left: total − sum(partPayers).
   */
  partPayers: Record<string, number>;
  /** Settle-up payments already made. */
  payments: Payment[];
}

export type NewItem = Omit<GroceryItem, "id" | "sharedBy">;
