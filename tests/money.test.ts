import { describe, expect, test } from "bun:test";
import {
  formatMoney,
  formatQuantity,
  lineCost,
  minorToInput,
  parsePrice,
  parseQuantity,
} from "../src/lib/money";

const ok = (r: ReturnType<typeof parsePrice>) => (r.ok ? r.value : `ERR:${r.error}`);

describe("parsePrice", () => {
  test.each([
    ["40", 4000],
    ["40.5", 4050],
    ["40.50", 4050],
    ["40.", 4000],
    [".5", 50],
    ["0.01", 1],
    ["1,299.99", 129999],
    [" 12 ", 1200],
    ["0.1", 10],
    ["0.29", 29], // classic float trap: 0.29 * 100 = 28.999999999999996
    ["1000000", 100000000],
  ])("%p → %p paise", (input, expected) => expect(ok(parsePrice(input))).toBe(expected));

  test.each(["", "abc", "-5", "1.234", "1e3", "0", "0.00", "1.2.3", "₹40", "1000000.01", "Infinity", "NaN"])(
    "rejects %p",
    (input) => expect(parsePrice(input).ok).toBe(false),
  );
});

describe("parseQuantity", () => {
  test.each([
    ["1", 1000],
    ["1.5", 1500],
    ["0.25", 250],
    ["0.001", 1],
    [".5", 500],
    ["9999", 9999000],
  ])("%p → %p milli", (input, expected) => expect(ok(parseQuantity(input))).toBe(expected));

  test.each(["", "0", "-1", "1.2345", "10000", "x"])("rejects %p", (input) =>
    expect(parseQuantity(input).ok).toBe(false),
  );
});

describe("lineCost", () => {
  test("whole quantities", () => expect(lineCost(4000, 2000)).toBe(8000));
  test("fractional quantity", () => expect(lineCost(4000, 1500)).toBe(6000)); // 1.5 × ₹40
  test("rounds half up", () => expect(lineCost(1, 500)).toBe(1)); // 0.5 paise → 1
  test("rounds down below half", () => expect(lineCost(1, 499)).toBe(0));
  test("₹33.33 × 0.333 kg = ₹11.10 (1109.889 paise)", () => expect(lineCost(3333, 333)).toBe(1110));
  test("₹19.99 × 3 = ₹59.97", () => expect(lineCost(1999, 3000)).toBe(5997));
  test("maximum values stay exact", () => {
    const n = lineCost(100000000, 9999000);
    expect(Number.isSafeInteger(n)).toBe(true);
    expect(n).toBe(999900000000);
  });
});

describe("formatting", () => {
  test("formatMoney uses Indian grouping and 2 decimals", () => {
    expect(formatMoney(0)).toBe("₹0.00");
    expect(formatMoney(5)).toBe("₹0.05");
    expect(formatMoney(123456)).toBe("₹1,234.56");
    expect(formatMoney(10000000)).toBe("₹1,00,000.00");
    expect(formatMoney(-2550)).toBe("-₹25.50");
  });
  test("formatQuantity trims zeros", () => {
    expect(formatQuantity(1000)).toBe("1");
    expect(formatQuantity(1500)).toBe("1.5");
    expect(formatQuantity(250)).toBe("0.25");
    expect(formatQuantity(1)).toBe("0.001");
  });
  test("minorToInput round-trips through parsePrice", () => {
    for (const v of [1, 50, 99, 100, 4050, 129999]) expect(ok(parsePrice(minorToInput(v)))).toBe(v);
  });
});

import { formatShortDate, todayISO } from "../src/lib/dates";

describe("dates", () => {
  test("todayISO uses local date parts", () => expect(todayISO(new Date(2026, 0, 5, 1, 30))).toBe("2026-01-05"));
  test("formatShortDate parses as local date", () => expect(formatShortDate("2026-12-19")).toBe("19 Dec"));
});
