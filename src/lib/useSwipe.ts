import { useRef, useState } from "react";

interface SwipeOptions {
  onSwipeLeft?: () => void;   // reveal delete / destructive
  onSwipeRight?: () => void;  // complete / positive
  threshold?: number;         // px to trigger
  maxReveal?: number;         // px clamp for visual offset
}

/**
 * Mobile-first horizontal swipe gesture.
 * Returns props to spread on a wrapper + a translateX offset for visual feedback.
 */
export function useSwipe({ onSwipeLeft, onSwipeRight, threshold = 64, maxReveal = 96 }: SwipeOptions) {
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const locked = useRef<"x" | "y" | null>(null);
  const [offset, setOffset] = useState(0);

  const reset = () => { startX.current = null; startY.current = null; locked.current = null; setOffset(0); };

  const handlers = {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      startX.current = t.clientX; startY.current = t.clientY; locked.current = null;
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (startX.current === null || startY.current === null) return;
      const t = e.touches[0];
      const dx = t.clientX - startX.current;
      const dy = t.clientY - startY.current;
      if (!locked.current) {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          locked.current = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        }
      }
      if (locked.current === "x") {
        const clamped = Math.max(-maxReveal, Math.min(maxReveal, dx));
        setOffset(clamped);
      }
    },
    onTouchEnd: () => {
      if (locked.current === "x") {
        if (offset <= -threshold) onSwipeLeft?.();
        else if (offset >= threshold) onSwipeRight?.();
      }
      reset();
    },
    onTouchCancel: reset,
  };

  return { handlers, offset };
}
