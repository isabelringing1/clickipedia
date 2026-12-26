import { describe, expect, it } from "vitest";
import {
  MAX_COUNT_MS,
  counterDone,
  counterValue,
  createCounter,
  retargetCounter,
} from "./smoothNumber.js";

describe("smooth number counter", () => {
  it("counts up steadily over the time the value took to change", () => {
    let counter = createCounter(10, 0);
    counter = retargetCounter(counter, 20, 250);
    expect(counterValue(counter, 250)).toBe(10);
    expect(counterValue(counter, 375)).toBe(15);
    expect(counterValue(counter, 500)).toBe(20);
    expect(counterDone(counter, 499)).toBe(false);
    expect(counterDone(counter, 500)).toBe(true);
  });

  it("counts on from what it shows when the value changes mid-count", () => {
    let counter = createCounter(0, 0);
    counter = retargetCounter(counter, 100, 200); // 200 ms to count
    counter = retargetCounter(counter, 300, 300); // halfway: shows 50
    expect(counterValue(counter, 300)).toBe(50);
    expect(counterValue(counter, 400)).toBe(300);
  });

  it("drops at once when the value goes down", () => {
    let counter = createCounter(50, 0);
    counter = retargetCounter(counter, 20, 250);
    expect(counterValue(counter, 250)).toBe(20);
    expect(counterDone(counter, 250)).toBe(true);
  });

  it("never shows more than the value", () => {
    let counter = createCounter(0, 0);
    counter = retargetCounter(counter, 7, 250);
    for (let now = 250; now <= 600; now += 10) {
      expect(counterValue(counter, now)).toBeLessThanOrEqual(7);
    }
  });

  it("lands quickly after a long pause", () => {
    let counter = createCounter(1, 0);
    counter = retargetCounter(counter, 2, 60000);
    expect(counterValue(counter, 60000 + MAX_COUNT_MS)).toBe(2);
  });
});
