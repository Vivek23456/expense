import { useEffect, useRef, useState } from "react";

/** Holds the last removed thing for a few seconds so the user can undo it. */
export function useUndo<T>(ms = 5000) {
  const [pending, setPending] = useState<T | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return {
    pending,
    offer(value: T) {
      window.clearTimeout(timer.current);
      setPending(value);
      timer.current = window.setTimeout(() => setPending(null), ms);
    },
    dismiss() {
      window.clearTimeout(timer.current);
      setPending(null);
    },
  };
}

/** Two-step confirm for destructive buttons: first tap arms it, second tap (within `ms`) confirms. */
export function useConfirmTap(ms = 3000) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), ms);
    return () => window.clearTimeout(t);
  }, [armed, ms]);

  return {
    armed,
    tap(onConfirm: () => void) {
      if (!armed) return setArmed(true);
      setArmed(false);
      onConfirm();
    },
  };
}
