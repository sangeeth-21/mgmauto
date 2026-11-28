import { animate, useReducedMotion, type Variants } from "motion/react";
import { useEffect, useRef, type MouseEvent } from "react";

export const EASE = [0.2, 0, 0, 1] as const;

/** Parent variant: staggers its children's `fadeUp`. */
export const stagger = (gap = 0.06, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: delay } },
});

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};

export const pageTransition = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.15, ease: EASE } },
};

export const pillSpring = { type: "spring", stiffness: 520, damping: 40 } as const;

/** Animates a number from its previous value to `value`. */
export function CountUp({ value, format = (n: number) => String(Math.round(n)) }: {
  value: number;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const from = useRef(0);
  const reduce = useReducedMotion();
  const fmt = useRef(format);
  fmt.current = format;

  useEffect(() => {
    const controls = animate(from.current, value, {
      duration: reduce ? 0 : 1.1,
      ease: EASE,
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = fmt.current(v);
      },
    });
    from.current = value;
    return () => controls.stop();
  }, [value, reduce]);

  return <span ref={ref}>{format(from.current)}</span>;
}

/** Mouse-follow spotlight: pair with the `.spot` CSS class. */
export function spotlight(e: MouseEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
}
