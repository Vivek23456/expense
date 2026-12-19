/**
 * Money helpers.
 *
 * All amounts are stored as INTEGER minor units (paise for INR). We never do
 * arithmetic on floating-point rupees, so 0.1 + 0.2 style errors cannot happen.
 * Quantities are stored as integer thousandths ("milli-units") so 1.5 kg = 1500.
 */

export const CURRENCY = "INR";
export const LOCALE = "en-IN";

/** Upper bounds keep every intermediate product well inside Number.MAX_SAFE_INTEGER. */
export const MAX_UNIT_PRICE_MINOR = 10_00_000_00; // ₹10,00,000.00 per unit (1e8 paise)
export const MAX_QTY_MILLI = 9_999_000; // 9,999 units
// Worst-case product: 1e8 × 9.999e6 ≈ 1e15 < Number.MAX_SAFE_INTEGER (≈ 9e15).

export type ParseResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

const PRICE_RE = /^(?:(\d+)(?:\.(\d{0,2}))?|\.(\d{1,2}))$/;
const QTY_RE = /^(?:(\d+)(?:\.(\d{0,3}))?|\.(\d{1,3}))$/;

function clean(input: string): string {
  // Allow "1,200.50" and stray spaces; nothing else.
  return input.trim().replace(/[,\s]/g, "");
}

/** Converts a decimal string into an integer scaled by 10^decimals, without floats. */
function toScaledInt(whole: string, frac: string, decimals: number): number {
  const fracPadded = (frac + "0".repeat(decimals)).slice(0, decimals);
  const scale = 10 ** decimals;
  return Number(whole || "0") * scale + Number(fracPadded || "0");
}

/** Parses a price like "40", "40.5", "1,299.99" into paise. */
export function parsePrice(input: string): ParseResult {
  const s = clean(input);
  if (s === "") return { ok: false, error: "Enter a price" };
  const m = PRICE_RE.exec(s);
  if (!m) return { ok: false, error: "Use a number with up to 2 decimals" };
  const value = m[3] !== undefined ? toScaledInt("0", m[3], 2) : toScaledInt(m[1], m[2] ?? "", 2);
  if (value <= 0) return { ok: false, error: "Price must be more than 0" };
  if (value > MAX_UNIT_PRICE_MINOR) return { ok: false, error: "Price is too large" };
  return { ok: true, value };
}

/** Parses a quantity like "2", "1.5", "0.250" into milli-units. */
export function parseQuantity(input: string): ParseResult {
  const s = clean(input);
  if (s === "") return { ok: false, error: "Enter a quantity" };
  const m = QTY_RE.exec(s);
  if (!m) return { ok: false, error: "Use a number with up to 3 decimals" };
  const value = m[3] !== undefined ? toScaledInt("0", m[3], 3) : toScaledInt(m[1], m[2] ?? "", 3);
  if (value <= 0) return { ok: false, error: "Quantity must be more than 0" };
  if (value > MAX_QTY_MILLI) return { ok: false, error: "Quantity is too large" };
  return { ok: true, value };
}

/**
 * Line cost = unit price × quantity, rounded half-up to the nearest paisa.
 * Pure integer arithmetic: (pricePaise × qtyMilli) / 1000.
 */
export function lineCost(unitPriceMinor: number, qtyMilli: number): number {
  const n = unitPriceMinor * qtyMilli; // exact: see MAX_* bounds above
  const q = Math.trunc(n / 1000);
  const r = n - q * 1000;
  return r >= 500 ? q + 1 : q;
}

export function sum(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += v;
  return total;
}

const formatter = new Intl.NumberFormat(LOCALE, {
  style: "currency",
  currency: CURRENCY,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Formats integer paise for display, e.g. 123456 → "₹1,234.56". */
export function formatMoney(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(Math.round(minor));
  const whole = Math.trunc(abs / 100);
  const frac = abs % 100;
  // Format via a string built from integers so no float drift reaches the UI.
  return sign + formatter.format(Number(`${whole}.${String(frac).padStart(2, "0")}`));
}

/** Milli-units → "1.5", "2", "0.25". */
export function formatQuantity(qtyMilli: number): string {
  const whole = Math.trunc(qtyMilli / 1000);
  const frac = qtyMilli % 1000;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(3, "0").replace(/0+$/, "")}`;
}

/** Paise → editable string "40.50" (used when loading an item back into the form). */
export function minorToInput(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const frac = minor % 100;
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, "0")}`;
}
