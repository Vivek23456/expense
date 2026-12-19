import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect } from "react";
import { formatMoney } from "../lib/money";

interface Props {
  /** Amount in paise. */
  value: number;
  className?: string;
}

/**
 * Counts smoothly to the new amount. Uses a tween (not a spring) so it never
 * overshoots and always lands EXACTLY on the real value. Screen readers get the
 * exact amount, never the in-between frames.
 */
export function AnimatedAmount({ value, className }: Props) {
  const reduceMotion = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => formatMoney(Math.round(v)));

  useEffect(() => {
    if (reduceMotion) {
      mv.jump(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.45, ease: "easeOut" });
    return () => controls.stop();
  }, [value, reduceMotion, mv]);

  return (
    <span className={className}>
      <motion.span aria-hidden="true">{text}</motion.span>
      <span className="ms-sr-only">{formatMoney(value)}</span>
    </span>
  );
}
