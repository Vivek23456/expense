import { describe, expect, test } from "bun:test";
import { sum } from "../src/lib/money";
import { describePayers, draftFrom, readDraft, validateContributions } from "../src/lib/payers";
import { computeLedger } from "../src/features/trip/lib/ledger";
import { initialTrip, removeBlockedReason, tripReducer } from "../src/features/trip/model/reducer";
import { parseTrip } from "../src/features/trip/model/storage";
import { parseGroup } from "../src/features/expenses/model/storage";
import { billReducer, initialState } from "../src/features/groceries/model/reducer";
import { parseState } from "../src/features/groceries/model/storage";
import { computeBalances, computePaid, computeSplit } from "../src/features/groceries/lib/split";
import { settleUp } from "../src/lib/settle";
import type { TripState } from "../src/features/trip/model/types";

const P = [
  { id: "v", name: "Vivek" },
  { id: "r", name: "Rahul" },
  { id: "p", name: "Priya" },
];

function trip(): TripState {
  return P.reduce((s, p) => tripReducer(s, { type: "person/add", id: p.id, name: p.name }), initialTrip);
}
const expense = (amountMinor: number, paidBy: Record<string, number>) => ({
  title: "Hotel",
  amountMinor,
  paidBy,
  splitAmong: [],
  category: "stay" as const,
  date: "2026-12-19",
});

describe("several people paying one expense", () => {
  test("hotel ₹6,000: Vivek paid ₹4,000 and Rahul ₹2,000, split 3 ways", () => {
    const s = tripReducer(trip(), { type: "expense/add", id: "h", expense: expense(600000, { v: 400000, r: 200000 }) });
    const l = computeLedger(s.expenses, s.people, s.payments);
    expect(l.paid.get("v")).toBe(400000);
    expect(l.paid.get("r")).toBe(200000);
    expect(l.balance.get("v")).toBe(200000); // paid 4,000 − share 2,000
    expect(l.balance.get("r")).toBe(0); // paid 2,000 − share 2,000
    expect(l.balance.get("p")).toBe(-200000);
    expect(l.transfers).toEqual([{ from: "p", to: "v", amount: 200000 }]);
  });

  test("payers that don't add up to the amount are rejected", () => {
    const s = trip();
    expect(tripReducer(s, { type: "expense/add", id: "h", expense: expense(600000, { v: 400000 }) })).toBe(s);
    expect(tripReducer(s, { type: "expense/add", id: "h", expense: expense(600000, { v: 400000, r: 300000 }) })).toBe(s);
    expect(tripReducer(s, { type: "expense/add", id: "h", expense: expense(600000, { v: 600000, ghost: 0 }) }).expenses[0].paidBy).toEqual({ v: 600000 });
  });

  test("every co-payer is protected from removal", () => {
    const s = tripReducer(trip(), { type: "expense/add", id: "h", expense: expense(600000, { v: 400000, r: 200000 }) });
    expect(removeBlockedReason(s, "r")).toContain("paid for 1 expense");
    expect(removeBlockedReason(s, "p")).toBeNull();
  });

  test("ledger invariants with random co-payers (fuzz)", () => {
    for (let k = 0; k < 300; k++) {
      let s = trip();
      for (let i = 0; i < 8; i++) {
        const amount = 2 + Math.floor(Math.random() * 1_000_000);
        const a = 1 + Math.floor(Math.random() * (amount - 1));
        const [x, y] = [P[i % 3].id, P[(i + 1) % 3].id];
        s = tripReducer(s, { type: "expense/add", id: `${i}`, expense: expense(amount, { [x]: a, [y]: amount - a }) });
      }
      const l = computeLedger(s.expenses, s.people, s.payments);
      expect(sum([...l.paid.values()])).toBe(l.total);
      expect(sum([...l.balance.values()])).toBe(0);
    }
  });
});

describe("form draft", () => {
  test("single mode: chosen person pays everything", () => {
    const r = readDraft({ mode: "single", single: "r", raw: {} }, 5000, P);
    expect(r).toMatchObject({ ok: true, contributions: { r: 5000 } });
  });
  test("multiple mode: shows what's left, then accepts when it adds up", () => {
    const draft = { mode: "multiple" as const, single: "v", raw: { v: "4000" } };
    expect(readDraft(draft, 600000, P)).toMatchObject({ ok: false, error: "₹2,000.00 left to assign", paidSoFar: 400000 });
    expect(readDraft({ ...draft, raw: { v: "4000", r: "2,500" } }, 600000, P)).toMatchObject({ ok: false, error: "₹500.00 more than the total" });
    expect(readDraft({ ...draft, raw: { v: "4000", r: "2000", p: "" } }, 600000, P)).toMatchObject({
      ok: true,
      contributions: { v: 400000, r: 200000 },
    });
    expect(readDraft({ ...draft, raw: { v: "40.123" } }, 600000, P)).toMatchObject({ ok: false, badIds: ["v"] });
  });
  test("editing loads several payers back into multiple mode", () => {
    expect(draftFrom({ v: 400000, r: 200050 }, P)).toEqual({ mode: "multiple", single: "v", raw: { v: "4000", r: "2000.50" } });
    expect(draftFrom({ r: 5000 }, P)).toEqual({ mode: "single", single: "r", raw: {} });
  });
  test("descriptions", () => {
    expect(describePayers({ v: 100 }, P)).toBe("Vivek paid");
    expect(describePayers({ v: 400000, r: 200000 }, P)).toBe("Vivek ₹4,000.00 + Rahul ₹2,000.00 paid");
    expect(validateContributions(100, {}, P)).toBe("Choose who paid");
  });
});

describe("older saved data (single payer id) still loads", () => {
  test("trip", () => {
    const old = {
      tripName: "Goa",
      people: P,
      expenses: [{ id: "1", title: "Hotel", amountMinor: 600000, category: "stay", paidBy: "v", splitAmong: [], date: "2026-12-19" }],
    };
    const s = parseTrip(old);
    expect(s.expenses[0].paidBy).toEqual({ v: 600000 });
    expect(s.payments).toEqual([]);
  });
  test("any expense", () => {
    const old = {
      groupName: "Flat",
      people: P,
      expenses: [{ id: "1", title: "Rent", amountMinor: 3000, category: "rent", paidBy: "r", split: { mode: "equal", among: [] }, date: "2026-12-19" }],
    };
    expect(parseGroup(old).expenses[0].paidBy).toEqual({ r: 3000 });
  });
  test("stored payers that don't add up are rejected", () => {
    const bad = {
      people: P,
      expenses: [{ id: "1", title: "x", amountMinor: 3000, category: "stay", paidBy: { v: 1000 }, splitAmong: [], date: "2026-12-19" }],
    };
    expect(parseTrip(bad)).toEqual(initialTrip);
  });
});

describe("groceries: others paid part of the bill", () => {
  function bill() {
    let s = P.reduce((acc, p) => billReducer(acc, { type: "person/add", id: p.id, name: p.name }), initialState); // Vivek main payer
    s = billReducer(s, { type: "item/add", id: "a", item: { name: "Atta", qtyMilli: 1000, unit: "pack", unitPriceMinor: 30000 } }); // ₹300
    return s;
  }

  test("main payer covers the rest", () => {
    const s = billReducer(bill(), { type: "partPayer/set", id: "r", amountMinor: 12000 });
    expect(Object.fromEntries(computePaid(30000, s.paidBy, s.partPayers))).toEqual({ r: 12000, v: 18000 });
    const t = settleUp(computeBalances(computeSplit(s.items, s.people), s.paidBy, s.partPayers));
    // shares ₹100 each: Rahul paid 120 → gets 20 back; Vivek paid 180 → gets 80; Priya owes 100
    expect(t).toEqual([
      { from: "p", to: "v", amount: 8000 },
      { from: "p", to: "r", amount: 2000 },
    ]);
  });

  test("rules: main payer can't be a part-payer; 0 removes; switching payer drops them", () => {
    let s = bill();
    expect(billReducer(s, { type: "partPayer/set", id: "v", amountMinor: 100 })).toBe(s);
    s = billReducer(s, { type: "partPayer/set", id: "r", amountMinor: 5000 });
    expect(billReducer(s, { type: "partPayer/set", id: "r", amountMinor: 0 }).partPayers).toEqual({});
    expect(billReducer(s, { type: "paidBy/set", id: "r" }).partPayers).toEqual({});
  });

  test("part-payers can't be removed; storage round-trips; old saves load", () => {
    const s = billReducer(bill(), { type: "partPayer/set", id: "p", amountMinor: 5000 });
    expect(billReducer(s, { type: "person/remove", id: "p" })).toBe(s);
    expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s);
    const { partPayers: _drop, ...old } = s;
    void _drop;
    expect(parseState(JSON.parse(JSON.stringify(old))).partPayers).toEqual({});
  });

  test("clearing the bill clears part-payers", () => {
    const s = billReducer(bill(), { type: "partPayer/set", id: "r", amountMinor: 100 });
    expect(billReducer(s, { type: "items/clear" }).partPayers).toEqual({});
  });
});
