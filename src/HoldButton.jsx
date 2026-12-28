import { useEffect, useRef } from "react";

// A − or + button that steps once when pressed, then, held down past
// HOLD_DELAY_MS, by HOLD_STEP every `repeatMs` (HOLD_REPEAT_MS unless
// given). Given `onHold`, it
// instead calls that once when the hold starts, and stops there. `onStep`
// is given the step; both are read when called, so they may change while
// held.
const HOLD_DELAY_MS = 400;
const HOLD_REPEAT_MS = 100;
const HOLD_STEP = 10;

export default function HoldButton({
  onStep,
  onHold,
  repeatMs = HOLD_REPEAT_MS,
  disabled,
  children,
  ...props
}) {
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  const holdRef = useRef(onHold);
  holdRef.current = onHold;
  const timers = useRef({ delay: null, repeat: null });
  const stop = () => {
    clearTimeout(timers.current.delay);
    clearInterval(timers.current.repeat);
    timers.current = { delay: null, repeat: null };
  };
  useEffect(() => stop, []);
  useEffect(() => {
    if (disabled) stop();
  }, [disabled]);
  return (
    <button
      {...props}
      type="button"
      disabled={disabled}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        stop();
        stepRef.current(1);
        timers.current.delay = setTimeout(() => {
          if (holdRef.current) {
            holdRef.current();
            return;
          }
          timers.current.repeat = setInterval(
            () => stepRef.current(HOLD_STEP),
            repeatMs,
          );
        }, HOLD_DELAY_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      // From the keyboard (a pointer's press has already stepped).
      onClick={(event) => {
        if (event.detail === 0) stepRef.current(1);
      }}
    >
      {children}
    </button>
  );
}
