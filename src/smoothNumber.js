// The number a smoothly counting display shows: when its value goes up, it
// counts there at a steady pace over about as long as the value took to
// change, so a count that grows in steps every 250 ms looks like it grows
// continuously. When the value goes down (spending), it drops at once.

// The longest a count takes to reach a new value: after a pause, a step
// still lands quickly.
export const MAX_COUNT_MS = 400;

export function createCounter(value, now) {
  return { from: value, to: value, start: now, duration: 0, changedAt: now };
}

// The number shown at `now`.
export function counterValue(counter, now) {
  if (counter.duration <= 0) return counter.to;
  const progress = Math.min(1, (now - counter.start) / counter.duration);
  return counter.from + (counter.to - counter.from) * progress;
}

// Whether the counter has reached its value by `now`.
export function counterDone(counter, now) {
  return counter.duration <= 0 || now - counter.start >= counter.duration;
}

// Points the counter at a new value, counting on from what it shows now.
export function retargetCounter(counter, value, now) {
  if (value === counter.to) return counter;
  const shown = counterValue(counter, now);
  const sinceChange = now - counter.changedAt;
  if (!(value > shown) || !Number.isFinite(value) || !Number.isFinite(shown)) {
    return { from: value, to: value, start: now, duration: 0, changedAt: now };
  }
  return {
    from: shown,
    to: value,
    start: now,
    duration: Math.min(MAX_COUNT_MS, Math.max(0, sinceChange)),
    changedAt: now,
  };
}
