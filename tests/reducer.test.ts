import { describe, expect, test } from "bun:test";
import { billReducer, initialState } from "../src/features/groceries/model/reducer";
import { validatePersonName } from "../src/lib/people";
import { parseState } from "../src/features/groceries/model/storage";
import type { BillState, NewItem } from "../src/features/groceries/model/types";

const milk: NewItem = { name: "  Milk ", qtyMilli: 2000, unit: "L", unitPriceMinor: 6000 };

function withPeople(...names: string[]): BillState {
  return names.reduce((s, name) => billReducer(s, { type: "person/add", id: name.toLowerCase(), name }), initialState);
}

describe("items", () => {
  test("add trims the name and defaults to everyone", () => {
    const s = billReducer(initialState, { type: "item/add", id: "1", item: milk });
    expect(s.items[0]).toEqual({ ...milk, name: "Milk", id: "1", sharedBy: [] });
  });

  test("update keeps id and sharers", () => {
    let s = withPeople("A", "B");
    s = billReducer(s, { type: "item/add", id: "1", item: milk });
    s = billReducer(s, { type: "item/toggleSharer", itemId: "1", personId: "b" });
    s = billReducer(s, { type: "item/update", id: "1", changes: { ...milk, unitPriceMinor: 5500 } });
    expect(s.items[0].unitPriceMinor).toBe(5500);
    expect(s.items[0].sharedBy).toEqual(["a"]);
  });

  test("remove + restore puts the item back at the same position", () => {
    let s = initialState;
    for (const id of ["1", "2", "3"]) s = billReducer(s, { type: "item/add", id, item: milk });
    const removed = s.items[1];
    s = billReducer(s, { type: "item/remove", id: "2" });
    s = billReducer(s, { type: "item/restore", item: removed, index: 1 });
    expect(s.items.map((i) => i.id)).toEqual(["1", "2", "3"]);
    // restoring twice is a no-op
    expect(billReducer(s, { type: "item/restore", item: removed, index: 1 }).items).toHaveLength(3);
  });
});

describe("sharers", () => {
  test("cannot untick the last sharer", () => {
    let s = withPeople("A", "B");
    s = billReducer(s, { type: "item/add", id: "1", item: milk });
    s = billReducer(s, { type: "item/toggleSharer", itemId: "1", personId: "a" });
    expect(s.items[0].sharedBy).toEqual(["b"]);
    s = billReducer(s, { type: "item/toggleSharer", itemId: "1", personId: "b" });
    expect(s.items[0].sharedBy).toEqual(["b"]);
  });

  test("ticking everyone back collapses to 'everyone'", () => {
    let s = withPeople("A", "B");
    s = billReducer(s, { type: "item/add", id: "1", item: milk });
    s = billReducer(s, { type: "item/toggleSharer", itemId: "1", personId: "a" });
    s = billReducer(s, { type: "item/toggleSharer", itemId: "1", personId: "a" });
    expect(s.items[0].sharedBy).toEqual([]);
  });

  test("removing a person cleans up sharers and payer", () => {
    let s = withPeople("A", "B", "C");
    s = billReducer(s, { type: "item/add", id: "1", item: milk });
    s = billReducer(s, { type: "item/toggleSharer", itemId: "1", personId: "c" }); // [a, b]
    s = billReducer(s, { type: "person/remove", id: "a" });
    expect(s.items[0].sharedBy).toEqual(["b"]);
    expect(s.paidBy).toBe("b");
    s = billReducer(s, { type: "person/remove", id: "b" });
    expect(s.items[0].sharedBy).toEqual([]); // only C left → everyone
  });
});

describe("people", () => {
  test("first person becomes the payer", () => expect(withPeople("A", "B").paidBy).toBe("a"));
  test("rejects empty and duplicate names (case-insensitive)", () => {
    const s = withPeople("Rahul");
    expect(validatePersonName("  ", s.people)).not.toBeNull();
    expect(validatePersonName("rahul", s.people)).not.toBeNull();
    expect(billReducer(s, { type: "person/add", id: "x", name: "RAHUL" })).toBe(s);
    expect(validatePersonName("Priya", s.people)).toBeNull();
  });
});

describe("storage", () => {
  test("round-trips valid state", () => {
    let s = withPeople("A", "B");
    s = billReducer(s, { type: "item/add", id: "1", item: milk });
    expect(parseState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  test("rejects corrupt data instead of showing wrong totals", () => {
    expect(parseState(null)).toEqual(initialState);
    expect(parseState({ items: [{ id: "1", name: "x", qtyMilli: 1.5, unit: "pc", unitPriceMinor: 100, sharedBy: [] }], people: [] })).toEqual(initialState);
    expect(parseState({ items: [], people: [], paidBy: "ghost" }).paidBy).toBeNull();
  });
});
