/**
 * Share links: the whole list is packed into the link itself, so no server is
 * needed. JSON → deflate → base64url keeps links short enough for WhatsApp/SMS.
 * Opening a link gives the receiver a copy; later edits do not sync either way.
 */

/** Bumped if the format ever changes, so old links can still be recognised. */
const VERSION = "1";
export const SHARE_PARAM = "share";

export interface SharePayload {
  tab: string;
  data: unknown;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function encodeShare(payload: SharePayload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(payload));
  return VERSION + toBase64Url(await pipe(json, new CompressionStream("deflate-raw")));
}

/** Returns null for anything that isn't a valid share code (truncated link, typo, tampering). */
export async function decodeShare(code: string): Promise<SharePayload | null> {
  try {
    if (!code.startsWith(VERSION)) return null;
    const bytes = await pipe(fromBase64Url(code.slice(VERSION.length)), new DecompressionStream("deflate-raw"));
    const raw: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof raw !== "object" || raw === null) return null;
    const { tab, data } = raw as Record<string, unknown>;
    return typeof tab === "string" ? { tab, data } : null;
  } catch {
    return null;
  }
}

/** Builds the full link for the current page, e.g. https://site/?share=1abc…#groceries */
export function shareUrl(code: string, tab: string): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set(SHARE_PARAM, code);
  url.hash = tab;
  return url.toString();
}
