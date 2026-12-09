import { describe, expect, it } from "vitest";

import {
  INSPIRATION_RATE,
  INSPIRATION_START_MAX,
  advanceInspiration,
  inspirationMax,
  inspirationRate,
  nextInspirationCards,
} from "./inspiration.js";

describe("Inspiration", () => {
  it("starts at the base rate and maximum", () => {
    expect(inspirationRate({})).toBe(INSPIRATION_RATE);
    expect(inspirationMax({})).toBe(INSPIRATION_START_MAX);
  });

  it("raises the maximum and rate with each upgrade bought", () => {
    const bought = {
      "inspiration-max-1": true,
      "inspiration-max-2": true,
      "inspiration-gain-1": true,
    };
    expect(inspirationMax(bought)).toBe(3000);
    expect(inspirationRate(bought)).toBe(20);
  });

  it("offers the next upgrade of each kind, each dearer than the last", () => {
    const [max, gain] = nextInspirationCards({});
    expect(max.id).toBe("inspiration-max-1");
    expect(gain.id).toBe("inspiration-gain-1");
    const [nextMax] = nextInspirationCards({ [max.id]: true });
    expect(nextMax.id).toBe("inspiration-max-2");
    expect(nextMax.cost).toBeGreaterThan(max.cost);
  });

  it("fills at the rate and stops at the maximum", () => {
    const game = { inspiration: 990 };
    expect(advanceInspiration(game, 0.5, { rate: 10, max: 1000 })).toBe(true);
    expect(game.inspiration).toBe(995);
    advanceInspiration(game, 5, { rate: 10, max: 1000 });
    expect(game.inspiration).toBe(1000);
    expect(advanceInspiration(game, 1, { rate: 10, max: 1000 })).toBe(false);
  });
});
