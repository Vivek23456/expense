import { describe, expect, test } from "bun:test";
import { decodeShare, encodeShare } from "../src/lib/share";

describe("share links", () => {
  test("round-trips data, including non-ASCII names", async () => {
    const data = { items: [{ name: "दूध", qty: 2 }], people: [{ id: "a", name: "Zoë" }] };
    const code = await encodeShare({ tab: "groceries", data });
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/); // safe to put in a URL as-is
    expect(await decodeShare(code)).toEqual({ tab: "groceries", data });
  });

  test("rejects broken or truncated codes", async () => {
    const code = await encodeShare({ tab: "trip", data: { people: [] } });
    expect(await decodeShare(code.slice(0, code.length - 6))).toBeNull();
    expect(await decodeShare("not-a-code")).toBeNull();
    expect(await decodeShare("")).toBeNull();
  });
});
