import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

/** Animated inline validation message. */
export function FieldError({ error }: { error: string | null }) {
  return (
    <AnimatePresence>
      {error && (
        <motion.p
          className="ms-error"
          role="alert"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
        >
          {error}
        </motion.p>
      )}
    </AnimatePresence>
  );
}

/** Label + control + error, laid out consistently across all forms. */
export function Field(props: { id: string; label: string; error: string | null; className?: string; children: ReactNode }) {
  return (
    <div className={`ms-field ${props.className ?? ""}`}>
      <label htmlFor={props.id}>{props.label}</label>
      {props.children}
      <FieldError error={props.error} />
    </div>
  );
}
