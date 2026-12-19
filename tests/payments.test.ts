import { describe, expect, test } from "bun:test";
import { computeLedger } from "../src/features/trip/lib/ledger";
import { initialTrip, removeBlockedReason, tripReducer } from "../src/features/trip/model/reducer";
import { parseTrip } from "../src/features/trip/model/storage";
import { billReducer, initialState } from "../src/features/groceries/model/reducer";
import { parseState } from "../src/features/groceries/model/storage";
import { computeBalances, computeSplit } from "../src/features/groceries/lib/split";
import { applyPayments, parsePayments, validatePayment, type Payment } from "../src/lib/payments";
import { sum } from "../src/lib/money";
import { settleUp } from "../src/lib/settle";
import type { TripState } from "../src/features/trip/model/types";

const P = [
  { id: "v", name: "Vivek" },
  { id: "r", name: "Rahul" },
  { id: "p", name: "Priya" },
];
const pay = (id: string, from: string, to: string, amountMinor: number): Payment => ({ id, from, to, amountMinor, date: "2026-12-19" });

// Goa trip from the earlier check: Vivek is owed ₹2,900; Rahul owes ₹700, Priya owes ₹2,200.
function goa(): TripState {
  let s = P.reduce((acc, p) => tripReducer(acc, { type: "person/add", id: p.id, name: p.name }), initialTrip);
  const add = (id: string, amountMinor: number, paidBy: string, splitAmong: string[] = []) =>
    (s = tripReducer(s, { type: "expense/add", id, expense: { title: id, amountMinor, paidBy: { [paidBy]: amountMinor }, splitAmong, category: "food", date: "2026-12-19" } }));
  add("hotel", 600000, "v");
  add("dinner", 150000, "r");
  add("petrol", 90000, "p", ["v", "p"]);
  add("tickets", 45000, "r");
  return s;
}

describe("applying payments", () => {
  test("before any payment", () => {
    const l = computeLedger(goa().expenses, P);
    expect(l.transfers).toEqual([
      { from: "p", to: "v", amount: 220000 },
      { from: "r", to: "v", amount: 70000 },
    ]);
  });

  test("full payment removes that debt; the other person still owes", () => {
    const s = tripReducer(goa(), { type: "payment/add", id: "x", payment: { from: "r", to: "v", amountMinor: 70000, date: "2026-12-19" } });
    const l = computeLedger(s.expenses, s.people, s.payments);
    expect(l.balance.get("r")).toBe(0);
    expect(l.transfers).toEqual([{ from: "p", to: "v", amount: 220000 }]);
    expect(l.sent.get("r")).toBe(70000);
    expect(l.received.get("v")).toBe(70000);
  });

  test("partial payment leaves exactly the remainder", () => {
    const s = tripReducer(goa(), { type: "payment/add", id: "x", payment: { from: "p", to: "v", amountMinor: 150000, date: "2026-12-19" } });
    const l = computeLedger(s.expenses, s.people, s.payments);
    expect(l.transfers).toContainEqual({ from: "p", to: "v", amount: 70000 }); // ₹2,200 − ₹1,500
    expect(l.transfers).toContainEqual({ from: "r", to: "v", amount: 70000 });
  });

  test("someone paying on another's behalf: Rahul pays Vivek all ₹2,900, so Priya now owes Rahul", () => {
    const s = tripReducer(goa(), { type: "payment/add", id: "x", payment: { from: "r", to: "v", amountMinor: 290000, date: "2026-12-19" } });
    const l = computeLedger(s.expenses, s.people, s.payments);
    expect(l.balance.get("v")).toBe(0);
    expect(l.transfers).toEqual([{ from: "p", to: "r", amount: 220000 }]);
  });

  test("everyone paid → nothing left, balances all zero", () => {
    let s = goa();
    s = tripReducer(s, { type: "payment/add", id: "1", payment: { from: "r", to: "v", amountMinor: 70000, date: "2026-12-19" } });
    s = tripReducer(s, { type: "payment/add", id: "2", payment: { from: "p", to: "v", amountMinor: 220000, date: "2026-12-19" } });
    const l = computeLedger(s.expenses, s.people, s.payments);
    expect(l.transfers).toEqual([]);
    expect([...l.balance.values()].every((b) => b === 0)).toBe(true);
    expect(l.total).toBe(885000); // payments never change the expense total
  });

  test("removing a payment brings the debt back", () => {
    let s = tripReducer(goa(), { type: "payment/add", id: "1", payment: { from: "r", to: "v", amountMinor: 70000, date: "2026-12-19" } });
    s = tripReducer(s, { type: "payment/remove", id: "1" });
    expect(computeLedger(s.expenses, s.people, s.payments).transfers).toHaveLength(2);
  });

  test("random payments keep balances summing to zero (fuzz)", () => {
    for (let k = 0; k < 500; k++) {
      const balances = new Map([["v", 290000], ["r", -70000], ["p", -220000]]);
      const ids = ["v", "r", "p"];
      const pays: Payment[] = [];
      for (let i = 0; i < 6; i++) {
        const from = ids[Math.floor(Math.random() * 3)];
        const to = ids.filter((x) => x !== from)[Math.floor(Math.random() * 2)];
        pays.push(pay(`${i}`, from, to, 1 + Math.floor(Math.random() * 300000)));
      }
      const after = applyPayments(balances, pays);
      expect(sum([...after.values()])).toBe(0);
      const t = settleUp(after);
      const settled = new Map(after);
      for (const x of t) {
        settled.set(x.from, settled.get(x.from)! + x.amount);
        settled.set(x.to, settled.get(x.to)! - x.amount);
      }
      expect([...settled.values()].every((v) => v === 0)).toBe(true);
    }
  });
});

describe("payment rules", () => {
  test("validation", () => {
    expect(validatePayment({ from: "v", to: "v", amountMinor: 100, date: "2026-12-19" }, P)).toContain("themselves");
    expect(validatePayment({ from: "v", to: "ghost", amountMinor: 100, date: "2026-12-19" }, P)).not.toBeNull();
    expect(validatePayment({ from: "v", to: "r", amountMinor: 0, date: "2026-12-19" }, P)).not.toBeNull();
    expect(validatePayment({ from: "v", to: "r", amountMinor: 1.5, date: "2026-12-19" }, P)).not.toBeNull();
    expect(validatePayment({ from: "v", to: "r", amountMinor: 100, date: "2026-12-19" }, P)).toBeNull();
  });

  test("reducer ignores invalid payments", () => {
    const s = goa();
    expect(tripReducer(s, { type: "payment/add", id: "x", payment: { from: "v", to: "v", amountMinor: 1, date: "2026-12-19" } })).toEqual(s);
  });

  test("people in a payment can't be removed", () => {
    let s = tripReducer(initialTrip, { type: "person/add", id: "a", name: "A" });
    s = tripReducer(s, { type: "person/add", id: "b", name: "B" });
    s = tripReducer(s, { type: "payment/add", id: "1", payment: { from: "a", to: "b", amountMinor: 100, date: "2026-12-19" } });
    expect(removeBlockedReason(s, "b")).toContain("recorded payment");
    expect(tripReducer(s, { type: "person/remove", id: "b" })).toBe(s);
  });

  test("clearing expenses also clears payments", () => {
    const s = tripReducer(goa(), { type: "payment/add", id: "1", payment: { from: "r", to: "v", amountMinor: 100, date: "2026-12-19" } });
    expect(tripReducer(s, { type: "expenses/clear" }).payments).toEqual([]);
  });
});

describe("storage", () => {
  test("older saved data without payments still loads", () => {
    const { payments: _omit, ...old } = goa();
    void _omit;
    const loaded = parseTrip(JSON.parse(JSON.stringify(old)));
    expect(loaded.expenses).toHaveLength(4);
    expect(loaded.payments).toEqual([]);
  });
  test("payments round-trip; bad payments are rejected", () => {
    const s = tripReducer(goa(), { type: "payment/add", id: "1", payment: { from: "r", to: "v", amountMinor: 500, date: "2026-12-19" } });
    expect(parseTrip(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(parsePayments([pay("1", "r", "ghost", 5)], P)).toBeNull();
    expect(parsePayments(undefined, P)).toEqual([]);
  });
});

describe("groceries with payments", () => {
  test("partial grocery payment reduces what's owed to the payer", () => {
    let s = P.reduce((acc, p) => billReducer(acc, { type: "person/add", id: p.id, name: p.name }), initialState); // Vivek pays
    s = billReducer(s, { type: "item/add", id: "milk", item: { name: "Milk", qtyMilli: 3000, unit: "L", unitPriceMinor: 6000 } }); // ₹180
    s = billReducer(s, { type: "payment/add", id: "1", payment: { from: "r", to: "v", amountMinor: 2000, date: "2026-12-19" } });
    const t = settleUp(applyPayments(computeBalances(computeSplit(s.items, s.people), s.paidBy), s.payments));
    expect(t).toContainEqual({ from: "r", to: "v", amount: 4000 }); // ₹60 share − ₹20 paid
    expect(t).toContainEqual({ from: "p", to: "v", amount: 6000 });
    expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});
