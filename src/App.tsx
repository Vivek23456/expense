import { MotionConfig } from "motion/react";
import { useEffect, useState } from "react";
import GroceriesPage from "./features/groceries/GroceriesPage";
import TripPage from "./features/trip/TripPage";
import ExpensesPage from "./features/expenses/ExpensesPage";
import "./styles/ui.css";
import "./App.css";

const TABS = [
  { id: "groceries", label: "🛒 Groceries", Page: GroceriesPage },
  { id: "trip", label: "🧳 Trip", Page: TripPage },
  { id: "expenses", label: "🧾 Any expense", Page: ExpensesPage },
] as const;

type TabId = (typeof TABS)[number]["id"];

/** The active calculator lives in the URL hash, so refresh / back button / shared links keep it. */
function tabFromHash(): TabId {
  const id = window.location.hash.slice(1);
  return TABS.some((t) => t.id === id) ? (id as TabId) : "groceries";
}

function App() {
  const [tab, setTab] = useState<TabId>(tabFromHash);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const { Page } = TABS.find((t) => t.id === tab)!;

  return (
    // reducedMotion="user": animations are skipped for people who turned on "reduce motion" in their OS.
    <MotionConfig reducedMotion="user">
      <nav className="app-tabs" aria-label="Calculators">
        {TABS.map((t) => (
          <a key={t.id} href={`#${t.id}`} aria-current={tab === t.id ? "page" : undefined}>
            {t.label}
          </a>
        ))}
      </nav>
      <Page key={tab} />
    </MotionConfig>
  );
}

export default App;
