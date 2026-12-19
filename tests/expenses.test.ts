import { describe, expect, test } from "bun:test";
import { buildLedger } from "../src/lib/ledger";
import { sum } from "../src/lib/money";
import { splitByWeights } from "../src/lib/settle";
import {
  computeParts,
  evenValues,
  formatPercent,
  parseSplitInput,
  validateSplit,
  valueToInput,
  type Split,
} from "../src/features/expenses/lib/split";
import { groupReducer, initialGroup, removeBlockedReason } from "../src/features/expenses/model/reducer";
import { parseGroup } from "../src/features/expenses/model/storage";
import type { GroupState, NewExpense } from "../src/features/expenses/model/types";

const P = [
  { id: "a", name: "A" },
  { id: "b", name: "B" },
  { id: "c", name: "C" },
];
const parts = (amount: number, split: Split, offset = 0) => Object.fromEntries(computeParts(amount, split, P, offset));

describe("splitByWeights", () => {
  test("proportional and exact", () => expect(splitByWeights(10000, [2, 1, 1])).toEqual([5000, 2500, 2500]));
  test("largest remainder gets the leftover paisa", () => expect(splitByWeights(100, [1, 1, 1])).toEqual([34, 33, 33]));
  test("leftover follows biggest remainder, not position", () =>
    expect(splitByWeights(10, [1, 2])).toEqual([3, 7])); // 3.33 / 6.67 → 3 / 7
  test("zero weights get nothing", () => expect(splitByWeights(1000, [0, 1, 0])).toEqual([0, 1000, 0]));
  test("throws with no weight", () => expect(() => splitByWeights(100, [0, 0])).toThrow());
  test("always sums exactly (fuzz)", () => {
    for (let k = 0; k < 3000; k++) {
      const amount = 1 + Math.floor(Math.random() * 1e8);
      const w = Array.from({ length: 1 + Math.floor(Math.random() * 8) }, () => Math.floor(Math.random() * 10001));
      if (sum(w) === 0) continue;
      const r = splitByWeights(amount, w, k);
      expect(sum(r)).toBe(amount);
      // each part within 1 paisa of its exact proportional value
      r.forEach((v, i) => expect(Math.abs(v - (amount * w[i]) / sum(w))).toBeLessThan(1));
    }
  });
});

describe("split modes", () => {
  test("equal among a subset", () => expect(parts(900, { mode: "equal", among: ["a", "c"] })).toEqual({ a: 450, c: 450 }));
  test("exact", () => expect(parts(1000, { mode: "exact", values: { a: 700, b: 300 } })).toEqual({ a: 700, b: 300 }));
  test("percent 50/30/20 of ₹999", () =>
    expect(parts(99900, { mode: "percent", values: { a: 5000, b: 3000, c: 2000 } })).toEqual({ a: 49950, b: 29970, c: 19980 }));
  test("percent 33.33/33.33/33.34 of ₹100", () => {
    const r = parts(10000, { mode: "percent", values: { a: 3333, b: 3333, c: 3334 } });
    expect(sum(Object.values(r))).toBe(10000);
  });
  test("shares 2:1:1 of ₹1,000", () =>
    expect(parts(100000, { mode: "shares", values: { a: 2, b: 1, c: 1 } })).toEqual({ a: 50000, b: 25000, c: 25000 }));

  test("validation messages", () => {
    expect(validateSplit(1000, { mode: "exact", values: { a: 700 } }, P)).toBe("₹3.00 still to assign");
    expect(validateSplit(1000, { mode: "exact", values: { a: 1200 } }, P)).toBe("₹2.00 more than the total");
    expect(validateSplit(1000, { mode: "percent", values: { a: 5000, b: 4000 } }, P)).toBe(
      "Percentages add up to 90%, need 100%",
    );
    expect(validateSplit(1000, { mode: "shares", values: {} }, P)).toBe("Give at least one person a part of it");
    expect(validateSplit(1000, { mode: "shares", values: { ghost: 1 } }, P)).toContain("isn't in the group");
    expect(validateSplit(1000, { mode: "exact", values: { a: 1000 } }, P)).toBeNull();
  });
});

describe("inputs", () => {
  test("parseSplitInput", () => {
    expect(parseSplitInput("exact", "")).toEqual({ ok: true, value: 0 });
    expect(parseSplitInput("exact", "12.5")).toEqual({ ok: true, value: 1250 });
    expect(parseSplitInput("exact", "1,200")).toEqual({ ok: true, value: 120000 });
    expect(parseSplitInput("exact", "12345678").ok).toBe(false); // > 7 digits
    expect(parseSplitInput("percent", "33.33")).toEqual({ ok: true, value: 3333 });
    expect(parseSplitInput("percent", "100")).toEqual({ ok: true, value: 10000 });
    expect(parseSplitInput("percent", "100.01").ok).toBe(false);
    expect(parseSplitInput("percent", "12.345").ok).toBe(false);
    expect(parseSplitInput("shares", "2")).toEqual({ ok: true, value: 2 });
    expect(parseSplitInput("shares", "1.5").ok).toBe(false);
    expect(parseSplitInput("shares", "101").ok).toBe(false);
    expect(parseSplitInput("shares", "-1").ok).toBe(false);
  });
  test("valueToInput round-trips", () => {
    for (const [mode, v] of [["exact", 1250], ["exact", 100], ["percent", 3333], ["percent", 1250], ["percent", 10000], ["shares", 3]] as const)
      expect(parseSplitInput(mode, valueToInput(mode, v))).toEqual({ ok: true, value: v });
  });
  test("formatPercent", () => {
    expect(formatPercent(3333)).toBe("33.33");
    expect(formatPercent(1250)).toBe("12.5");
    expect(formatPercent(5000)).toBe("50");
    expect(formatPercent(5)).toBe("0.05");
  });
  test("evenValues always validates", () => {
    expect(validateSplit(100, { mode: "exact", values: evenValues("exact", 100, ["a", "b", "c"]) }, P)).toBeNull();
    expect(validateSplit(100, { mode: "percent", values: evenValues("percent", 100, ["a", "b", "c"]) }, P)).toBeNull();
    expect(evenValues("shares", 100, ["a", "b"])).toEqual({ a: 1, b: 1 });
  });
});

const exp = (amountMinor: number, paidBy: string, split: Split): NewExpense => ({
  title: "x",
  amountMinor,
  paidBy: { [paidBy]: amountMinor },
  split,
  category: "party",
  date: "2026-12-19",
});
function group(...names: string[]): GroupState {
  return names.reduce((s, n) => groupReducer(s, { type: "person/add", id: n.toLowerCase(), name: n }), initialGroup);
}

describe("group reducer", () => {
  test("rejects splits that don't add up", () => {
    const s = group("A", "B");
    expect(groupReducer(s, { type: "expense/add", id: "1", expense: exp(1000, "a", { mode: "exact", values: { a: 500 } }) })).toBe(s);
    expect(groupReducer(s, { type: "expense/add", id: "1", expense: exp(1000, "a", { mode: "percent", values: { a: 5000 } }) })).toBe(s);
  });

  test("strips zero values when storing", () => {
    const s = groupReducer(group("A", "B"), {
      type: "expense/add",
      id: "1",
      expense: exp(1000, "a", { mode: "exact", values: { a: 1000, b: 0 } }),
    });
    expect(s.expenses[0].split).toEqual({ mode: "exact", values: { a: 1000 } });
  });

  test("can't remove someone with a custom share; can if they're only in an equal split", () => {
    let s = group("A", "B", "C");
    s = groupReducer(s, { type: "expense/add", id: "1", expense: exp(900, "a", { mode: "shares", values: { a: 1, b: 2 } }) });
    expect(removeBlockedReason(s, "b")).toContain("custom share");
    expect(groupReducer(s, { type: "person/remove", id: "b" })).toBe(s);
    expect(removeBlockedReason(s, "c")).toBeNull();
    s = groupReducer(s, { type: "person/remove", id: "c" });
    expect(s.people).toHaveLength(2);
  });

  test("mixed trip: ledger balances and settles exactly", () => {
    let s = group("A", "B", "C");
    s = groupReducer(s, { type: "expense/add", id: "1", expense: exp(300000, "a", { mode: "shares", values: { a: 2, b: 1, c: 1 } }) }); // rent
    s = groupReducer(s, { type: "expense/add", id: "2", expense: exp(99900, "b", { mode: "percent", values: { a: 5000, b: 3000, c: 2000 } }) });
    s = groupReducer(s, { type: "expense/add", id: "3", expense: exp(50000, "c", { mode: "exact", values: { a: 10000, b: 15000, c: 25000 } }) });
    s = groupReducer(s, { type: "expense/add", id: "4", expense: exp(10000, "c", { mode: "equal", among: [] }) });
    const l = buildLedger(
      s.expenses.map((e, i) => ({ ...e, parts: computeParts(e.amountMinor, e.split, s.people, i) })),
      s.people,
    );
    expect(l.total).toBe(459900);
    expect(l.share.get("a")).toBe(150000 + 49950 + 10000 + 3334);
    expect(l.share.get("b")).toBe(75000 + 29970 + 15000 + 3333);
    expect(l.share.get("c")).toBe(75000 + 19980 + 25000 + 3333);
    expect(sum([...l.balance.values()])).toBe(0);
    const after = new Map(l.balance);
    for (const t of l.transfers) {
      after.set(t.from, after.get(t.from)! + t.amount);
      after.set(t.to, after.get(t.to)! - t.amount);
    }
    expect([...after.values()].every((v) => v === 0)).toBe(true);
  });
});

describe("group storage", () => {
  test("round-trips", () => {
    const s = groupReducer(group("A", "B"), { type: "expense/add", id: "1", expense: exp(1000, "a", { mode: "percent", values: { a: 2500, b: 7500 } }) });
    expect(parseGroup(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  test("rejects a stored split that no longer adds up", () => {
    const s = groupReducer(group("A", "B"), { type: "expense/add", id: "1", expense: exp(1000, "a", { mode: "exact", values: { a: 1000 } }) });
    const tampered = { ...s, expenses: [{ ...s.expenses[0], amountMinor: 2000 }] };
    expect(parseGroup(tampered)).toEqual(initialGroup);
  });
});
