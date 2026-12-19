import { AnimatePresence, motion } from "motion/react";

export function UndoToast({ message, onUndo }: { message: string | null; onUndo: () => void }) {
  return (
    <AnimatePresence>
      {message !== null && (
        <motion.div
          className="ms-toast"
          role="status"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
        >
          <span>{message}</span>
          <button type="button" onClick={onUndo}>
            Undo
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
