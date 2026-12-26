import { useLayoutEffect, useRef } from "react";
import { formatNumber } from "./format.js";
import {
  counterDone,
  counterValue,
  createCounter,
  retargetCounter,
} from "./smoothNumber.js";

const reducedMotion =
  typeof window !== "undefined" && window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;

// A number that counts up smoothly to `value` instead of jumping (see
// smoothNumber.js), shown with `format` (formatNumber by default). The text
// is written straight to the page each frame rather than re-rendered by
// React, so many counts can run at once cheaply. With `animate` false the
// number jumps straight to `value` (for counts that change only on clicks,
// where the roll-up feels laggy).
function SmoothNumber({ value, format = formatNumber, animate = true }) {
  const ref = useRef(null);
  const counter = useRef(null);
  const frame = useRef(null);
  // Kept current so a frame already scheduled uses the latest format.
  const formatRef = useRef(format);
  formatRef.current = format;

  useLayoutEffect(() => {
    const node = ref.current;
    const write = (number) => {
      const text = formatRef.current(number);
      if (node.textContent !== text) node.textContent = text;
    };
    const now = performance.now();
    if (!counter.current || !animate || reducedMotion?.matches) {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      counter.current = createCounter(value, now);
      write(value);
      return;
    }
    counter.current = retargetCounter(counter.current, value, now);
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    const step = (time) => {
      write(counterValue(counter.current, time));
      if (counterDone(counter.current, time)) {
        frame.current = null;
      } else {
        frame.current = requestAnimationFrame(step);
      }
    };
    step(now);
  }, [value, animate]);

  useLayoutEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  return <span ref={ref} />;
}

export default SmoothNumber;
