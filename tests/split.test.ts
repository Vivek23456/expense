import { describe, expect, test } from "bun:test";
import { lineCost, sum } from "../src/lib/money";
import { computeBalances, computeSplit } from "../src/features/groceries/lib/split";
import { settleUp, splitEvenly } from "../src/lib/settle";
import type { GroceryItem, Person } from "../src/features/groceries/model/types";

const A: Person = { id: "a", name: "A" };
const B: Person = { id: "b", name: "B" };
const C: Person = { id: "c", name: "C" };

let n = 0;
const item = (pricePaise: number, qtyMilli = 1000, sharedBy: string[] = []): GroceryItem => ({
  id: `i${n++}`,
  name: "x",
  qtyMilli,
  unit: "pc",
  unitPriceMinor: pricePaise,
  sharedBy,
});

describe("splitEvenly", () => {
  test("₹100 / 3 = 33.34 + 33.33 + 33.33", () => expect(splitEvenly(10000, 3)).toEqual([3334, 3333, 3333]));
  test("offset rotates the extra paisa", () => expect(splitEvenly(10000, 3, 1)).toEqual([3333, 3334, 3333]));
  test("offset wraps", () => expect(splitEvenly(10001, 3, 2)).toEqual([3334, 3333, 3334]));
  test("throws on zero people", () => expect(() => splitEvenly(100, 0)).toThrow());
  test("parts always sum exactly (fuzz)", () => {
    for (let k = 0; k < 2000; k++) {
      const amount = Math.floor(Math.random() * 1e9);
      const people = 1 + Math.floor(Math.random() * 12);
      const parts = splitEvenly(amount, people, k);
      expect(sum(parts)).toBe(amount);
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
    }
  });
});

describe("computeSplit", () => {
  test("no people: total still computed", () => {
    const r = computeSplit([item(4000, 2000)], []);
    expect(r.total).toBe(8000);
    expect(r.owed.size).toBe(0);
  });

  test("everyone shares by default", () => {
    const r = computeSplit([item(9000)], [A, B, C]);
    expect([...r.owed.values()]).toEqual([3000, 3000, 3000]);
  });

  test("item shared by a subset", () => {
    const r = computeSplit([item(9000), item(5000, 1000, ["a", "b"])], [A, B, C]);
    expect(r.owed.get("a")).toBe(5500);
    expect(r.owed.get("b")).toBe(5500);
    expect(r.owed.get("c")).toBe(3000);
    expect(r.total).toBe(14000);
  });

  test("unknown sharer ids fall back to everyone", () => {
    const r = computeSplit([item(300, 1000, ["ghost"])], [A, B, C]);
    expect([...r.owed.values()]).toEqual([100, 100, 100]);
  });

  test("leftover paise rotate between items instead of always hitting the first person", () => {
    const r = computeSplit([item(100), item(100), item(100)], [A, B, C]); // ₹1 each, /3
    expect([...r.owed.values()]).toEqual([100, 100, 100]);
  });

  test("shares always add up to the total (fuzz)", () => {
    const people = [A, B, C, { id: "d", name: "D" }];
    for (let k = 0; k < 500; k++) {
      const items = Array.from({ length: 1 + Math.floor(Math.random() * 15) }, () => {
        const subset = people.filter(() => Math.random() < 0.5).map((p) => p.id);
        return item(1 + Math.floor(Math.random() * 500000), 1 + Math.floor(Math.random() * 20000), subset);
      });
      const r = computeSplit(items, people);
      expect(r.total).toBe(sum(items.map((i) => lineCost(i.unitPriceMinor, i.qtyMilli))));
      expect(sum([...r.owed.values()])).toBe(r.total);
    }
  });
});

describe("balances & settle up", () => {
  test("single payer: everyone else pays them their share", () => {
    const split = computeSplit([item(10000)], [A, B, C]); // 3334 / 3333 / 3333
    const balances = computeBalances(split, "a");
    expect(sum([...balances.values()])).toBe(0);
    const t = settleUp(balances);
    expect(t).toHaveLength(2);
    expect(t.every((x) => x.to === "a")).toBe(true);
    expect(sum(t.map((x) => x.amount))).toBe(6666);
  });

  test("payer who only bought for themselves: nothing to settle", () => {
    const split = computeSplit([item(5000, 1000, ["a"])], [A, B]);
    expect(settleUp(computeBalances(split, "a"))).toEqual([]);
  });

  test("payer who is not a sharer gets the full total back", () => {
    const split = computeSplit([item(5000, 1000, ["b", "c"])], [A, B, C]);
    const t = settleUp(computeBalances(split, "a"));
    expect(sum(t.map((x) => x.amount))).toBe(5000);
  });

  test("settleUp handles multiple creditors and debtors", () => {
    const balances = new Map([
      ["a", 500],
      ["b", 300],
      ["c", -600],
      ["d", -200],
    ]);
    const t = settleUp(balances);
    const net = new Map([...balances.keys()].map((k) => [k, 0]));
    for (const x of t) {
      net.set(x.from, net.get(x.from)! - x.amount);
      net.set(x.to, net.get(x.to)! + x.amount);
    }
    expect(Object.fromEntries(net)).toEqual(Object.fromEntries(balances));
    expect(t.length).toBeLessThanOrEqual(3);
  });
});
