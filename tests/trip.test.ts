import { describe, expect, test } from "bun:test";
import { sum } from "../src/lib/money";
import { computeLedger } from "../src/features/trip/lib/ledger";
import { initialTrip, removeBlockedReason, tripReducer } from "../src/features/trip/model/reducer";
import { parseTrip } from "../src/features/trip/model/storage";
import type { NewExpense, TripState } from "../src/features/trip/model/types";

const exp = (amountMinor: number, paidBy: string, splitAmong: string[] = [], category: NewExpense["category"] = "food"): NewExpense => ({
  title: "x",
  amountMinor,
  paidBy: { [paidBy]: amountMinor },
  splitAmong,
  category,
  date: "2026-12-19",
});

function trip(...names: string[]): TripState {
  return names.reduce((s, n) => tripReducer(s, { type: "person/add", id: n.toLowerCase(), name: n }), initialTrip);
}

function add(s: TripState, ...expenses: NewExpense[]): TripState {
  return expenses.reduce((acc, e, i) => tripReducer(acc, { type: "expense/add", id: `e${acc.expenses.length}-${i}`, expense: e }), s);
}

describe("ledger", () => {
  test("classic 3-person trip with different payers", () => {
    // A pays hotel ₹6000 (all), B pays dinner ₹1500 (all), C pays fuel ₹900 for A & C only
    const s = add(trip("A", "B", "C"), exp(600000, "a"), exp(150000, "b"), exp(90000, "c", ["a", "c"], "fuel"));
    const l = computeLedger(s.expenses, s.people);
    expect(l.total).toBe(840000);
    expect(l.share.get("a")).toBe(200000 + 50000 + 45000);
    expect(l.share.get("b")).toBe(200000 + 50000);
    expect(l.share.get("c")).toBe(200000 + 50000 + 45000);
    expect(l.balance.get("a")).toBe(600000 - 295000);
    expect(l.balance.get("b")).toBe(150000 - 250000);
    expect(l.balance.get("c")).toBe(90000 - 295000);
    expect(l.byCategory.get("fuel")).toBe(90000);
    // B owes 1000, C owes 2050, both to A
    expect(l.transfers).toEqual([
      { from: "c", to: "a", amount: 205000 },
      { from: "b", to: "a", amount: 100000 },
    ]);
  });

  test("invariants hold for random trips (fuzz)", () => {
    const names = ["A", "B", "C", "D", "E"];
    for (let k = 0; k < 400; k++) {
      let s = trip(...names);
      const n = 1 + Math.floor(Math.random() * 20);
      for (let i = 0; i < n; i++) {
        const payer = names[Math.floor(Math.random() * names.length)].toLowerCase();
        const subset = names.map((x) => x.toLowerCase()).filter(() => Math.random() < 0.5);
        s = add(s, exp(1 + Math.floor(Math.random() * 5_000_000), payer, subset));
      }
      const l = computeLedger(s.expenses, s.people);
      expect(sum([...l.paid.values()])).toBe(l.total);
      expect(sum([...l.share.values()])).toBe(l.total);
      expect(sum([...l.balance.values()])).toBe(0);
      expect(sum([...l.byCategory.values()])).toBe(l.total);
      // Applying the transfers zeroes everyone out, in at most n − 1 payments.
      const after = new Map(l.balance);
      for (const t of l.transfers) {
        after.set(t.from, after.get(t.from)! + t.amount);
        after.set(t.to, after.get(t.to)! - t.amount);
      }
      expect([...after.values()].every((v) => v === 0)).toBe(true);
      expect(l.transfers.length).toBeLessThanOrEqual(names.length - 1);
    }
  });
});

describe("trip reducer", () => {
  test("rejects an expense whose payer doesn't exist", () => {
    const s = trip("A");
    expect(tripReducer(s, { type: "expense/add", id: "1", expense: exp(100, "ghost") })).toBe(s);
  });

  test("a person who paid can't be removed; a person who only shared can", () => {
    let s = add(trip("A", "B", "C"), exp(300, "a", ["a", "b"]));
    expect(removeBlockedReason(s, "a")).toContain("paid for 1 expense");
    expect(tripReducer(s, { type: "person/remove", id: "a" })).toBe(s);
    s = tripReducer(s, { type: "person/remove", id: "b" });
    expect(s.people.map((p) => p.id)).toEqual(["a", "c"]);
    expect(s.expenses[0].splitAmong).toEqual(["a"]);
  });

  test("full selection is stored as 'everyone' so later joiners are included", () => {
    let s = add(trip("A", "B"), exp(1000, "a", ["a", "b"]));
    expect(s.expenses[0].splitAmong).toEqual([]);
    s = tripReducer(s, { type: "person/add", id: "c", name: "C" });
    const l = computeLedger(s.expenses, s.people);
    expect([...l.share.values()]).toEqual([334, 333, 333]);
  });

  test("update keeps id; remove + restore keeps position", () => {
    let s = add(trip("A"), exp(100, "a"), exp(200, "a"), exp(300, "a"));
    const id = s.expenses[1].id;
    s = tripReducer(s, { type: "expense/update", id, changes: exp(250, "a") });
    expect(s.expenses[1]).toMatchObject({ id, amountMinor: 250 });
    const removed = s.expenses[1];
    s = tripReducer(s, { type: "expense/remove", id });
    s = tripReducer(s, { type: "expense/restore", expense: removed, index: 1 });
    expect(s.expenses.map((e) => e.amountMinor)).toEqual([100, 250, 300]);
  });
});

describe("trip storage", () => {
  test("round-trips", () => {
    const s = add(trip("A", "B"), exp(1000, "b", ["a"]));
    expect(parseTrip(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  test("rejects expenses paid by unknown people or with bad amounts", () => {
    const s = add(trip("A"), exp(1000, "a"));
    expect(parseTrip({ ...s, people: [] })).toEqual(initialTrip);
    expect(parseTrip({ ...s, expenses: [{ ...s.expenses[0], amountMinor: 10.5 }] })).toEqual(initialTrip);
    expect(parseTrip({ ...s, expenses: [{ ...s.expenses[0], date: "19/12/2026" }] })).toEqual(initialTrip);
  });
});
