import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import GroceriesPage from "./features/groceries/GroceriesPage";
import TripPage from "./features/trip/TripPage";
import ExpensesPage from "./features/expenses/ExpensesPage";
import { initialState as initialBill } from "./features/groceries/model/reducer";
import { parseState as parseBill, STORAGE_KEY as BILL_KEY } from "./features/groceries/model/storage";
import { initialTrip } from "./features/trip/model/reducer";
import { parseTrip, STORAGE_KEY as TRIP_KEY } from "./features/trip/model/storage";
import { initialGroup } from "./features/expenses/model/reducer";
import { parseGroup, STORAGE_KEY as GROUP_KEY } from "./features/expenses/model/storage";
import { decodeShare, encodeShare, SHARE_PARAM, shareUrl } from "./lib/share";
import { saveJSON } from "./lib/storage";
import "./styles/ui.css";
import "./App.css";

/**
 * `parse` returns exactly `initial` (same object) when the data is malformed;
 * that is how a broken share link is told apart from a real one.
 */
const TABS = [
  { id: "groceries", label: "🛒 Groceries", noun: "grocery list", Page: GroceriesPage, key: BILL_KEY, parse: parseBill as (raw: unknown) => unknown, initial: initialBill as unknown },
  { id: "trip", label: "🧳 Trip", noun: "trip", Page: TripPage, key: TRIP_KEY, parse: parseTrip as (raw: unknown) => unknown, initial: initialTrip as unknown },
  { id: "expenses", label: "🧾 Any expense", noun: "expense group", Page: ExpensesPage, key: GROUP_KEY, parse: parseGroup as (raw: unknown) => unknown, initial: initialGroup as unknown },
] as const;

type TabId = (typeof TABS)[number]["id"];
type Tab = (typeof TABS)[number];

/** The active calculator lives in the URL hash, so refresh / back button / shared links keep it. */
function tabFromHash(): TabId {
  const id = window.location.hash.slice(1);
  return TABS.some((t) => t.id === id) ? (id as TabId) : "groceries";
}

/** A received share that has been decoded and validated, waiting for the user to accept it. */
type Incoming = { tab: Tab; state: unknown } | "invalid" | null;

function dropShareParam() {
  const url = new URL(window.location.href);
  url.searchParams.delete(SHARE_PARAM);
  window.history.replaceState(null, "", url);
}

function readSaved(tab: Tab): unknown {
  try {
    const text = localStorage.getItem(tab.key);
    return text ? tab.parse(JSON.parse(text)) : tab.initial;
  } catch {
    return tab.initial;
  }
}

function App() {
  const [tab, setTab] = useState<TabId>(tabFromHash);
  const [pageVersion, setPageVersion] = useState(0);
  const [incoming, setIncoming] = useState<Incoming>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Opened from a share link? Decode it, but don't overwrite anything until the user says so.
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get(SHARE_PARAM);
    if (!code) return;
    let cancelled = false;
    decodeShare(code).then((payload) => {
      if (cancelled) return;
      const target = TABS.find((t) => t.id === payload?.tab);
      const state = target && payload ? target.parse(payload.data) : null;
      setIncoming(target && state !== target.initial ? { tab: target, state } : "invalid");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!shareStatus) return;
    const t = setTimeout(() => setShareStatus(null), 3000);
    return () => clearTimeout(t);
  }, [shareStatus]);

  const current = TABS.find((t) => t.id === tab)!;
  const { Page } = current;

  async function handleShare() {
    const code = await encodeShare({ tab: current.id, data: readSaved(current) });
    const url = shareUrl(code, current.id);
    try {
      if (navigator.share) {
        await navigator.share({ title: `MoneySplit ${current.noun}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareStatus("Link copied. Paste it in WhatsApp or anywhere.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return; // closed the share sheet
      window.prompt("Copy this link:", url);
    }
  }

  function acceptIncoming() {
    if (!incoming || incoming === "invalid") return;
    saveJSON(incoming.tab.key, incoming.state);
    dropShareParam();
    window.location.hash = incoming.tab.id;
    setTab(incoming.tab.id);
    setPageVersion((v) => v + 1); // remount so the page reloads from storage
    setIncoming(null);
  }

  function dismissIncoming() {
    dropShareParam();
    setIncoming(null);
  }

  return (
    // reducedMotion="user": animations are skipped for people who turned on "reduce motion" in their OS.
    <MotionConfig reducedMotion="user">
      <nav className="app-tabs" aria-label="Calculators">
        {TABS.map((t) => (
          <a key={t.id} href={`#${t.id}`} aria-current={tab === t.id ? "page" : undefined}>
            {t.label}
          </a>
        ))}
        <button type="button" className="app-share" onClick={handleShare} title={`Share this ${current.noun} as a link`}>
          🔗 Share
        </button>
      </nav>

      {shareStatus && (
        <p className="app-banner" role="status">
          {shareStatus}
        </p>
      )}

      {incoming === "invalid" && (
        <div className="app-banner is-bad" role="alert">
          <span>This share link is broken or incomplete. Ask for it to be sent again.</span>
          <button type="button" className="ms-btn ms-btn-ghost" onClick={dismissIncoming}>
            OK
          </button>
        </div>
      )}

      {incoming && incoming !== "invalid" && (
        <div className="app-banner" role="alert">
          <span>
            Someone shared a {incoming.tab.noun} with you. Opening it <strong>replaces</strong> your current{" "}
            {incoming.tab.noun} on this device.
          </span>
          <span className="app-banner-actions">
            <button type="button" className="ms-btn ms-btn-primary" onClick={acceptIncoming}>
              Open it
            </button>
            <button type="button" className="ms-btn ms-btn-ghost" onClick={dismissIncoming}>
              Keep mine
            </button>
          </span>
        </div>
      )}

      <Page key={`${tab}-${pageVersion}`} />
    </MotionConfig>
  );
}

export default App;
