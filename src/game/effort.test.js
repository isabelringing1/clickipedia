import { describe, expect, it } from "vitest";

import {
  EFFORT_RATE,
  EFFORT_START_MAX,
  advanceEffort,
  effortMax,
  effortRate,
  nextEffortCards,
} from "./effort.js";

describe("Effort", () => {
  it("starts at the base rate and maximum", () => {
    expect(effortRate({})).toBe(EFFORT_RATE);
    expect(effortMax({})).toBe(EFFORT_START_MAX);
  });

  it("raises the maximum and rate with each upgrade bought", () => {
    const bought = {
      "effort-max-1": true,
      "effort-max-2": true,
      "effort-gain-1": true,
    };
    expect(effortMax(bought)).toBe(3000);
    expect(effortRate(bought)).toBe(EFFORT_RATE + 1);
  });

  it("offers the next upgrade of each kind, each dearer than the last", () => {
    const [max, gain] = nextEffortCards({});
    expect(max.id).toBe("effort-max-1");
    expect(gain.id).toBe("effort-gain-1");
    const [nextMax] = nextEffortCards({ [max.id]: true });
    expect(nextMax.id).toBe("effort-max-2");
    expect(nextMax.cost).toBeGreaterThan(max.cost);
  });

  it("fills at the rate and stops at the maximum", () => {
    const game = { effort: 990 };
    expect(advanceEffort(game, 0.5, { rate: 10, max: 1000 })).toBe(true);
    expect(game.effort).toBe(995);
    advanceEffort(game, 5, { rate: 10, max: 1000 });
    expect(game.effort).toBe(1000);
    expect(advanceEffort(game, 1, { rate: 10, max: 1000 })).toBe(false);
  });
});
