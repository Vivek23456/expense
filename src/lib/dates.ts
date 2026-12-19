/** Today's date as YYYY-MM-DD in the user's LOCAL timezone (toISOString would use UTC). */
export function todayISO(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

/** Formats YYYY-MM-DD as "19 Dec", parsing it as a LOCAL date (new Date("2026-12-19") is UTC midnight). */
export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return shortDate.format(new Date(y, m - 1, d));
}
