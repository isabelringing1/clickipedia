import { describe, expect, it } from "vitest";

import {
  EXPAND_COOLDOWN_MS,
  REASONING_EXPAND_GROWTH,
  REASONING_START_MAX,
  THINKER_RATE,
  advanceReasoning,
  autoThinkers,
  expandRevealable,
  FIRST_EXPAND_REVEAL_REASONING,
  nextReasoningCards,
  reasoningMax,
  thinkerRevealable,
  reasoningRate,
  reasoningUpgradeShown,
  think,
} from "./reasoning.js";

describe("Reasoning", () => {
  it("starts at 150 capacity and fills by itself not at all", () => {
    expect(reasoningMax({})).toBe(150);
    expect(REASONING_START_MAX).toBe(150);
    expect(reasoningRate({})).toBe(0);
  });

  it("adds one Reasoning a Think, up to the capacity", () => {
    const game = { reasoning: 98.5 };
    expect(think(game, 100)).toBe(true);
    expect(game.reasoning).toBe(99.5);
    think(game, 100);
    expect(game.reasoning).toBe(100);
    expect(think(game, 100)).toBe(false);
    // Over the capacity (from an Event), Think adds nothing.
    const over = { reasoning: 150 };
    expect(think(over, 100)).toBe(false);
    expect(over.reasoning).toBe(150);
  });

  it("multiplies capacity with each Expand and adds rate with each Auto Thinker", () => {
    const bought = {
      "reasoning-expand-1": true,
      "reasoning-expand-2": true,
      "reasoning-thinker-1": true,
      "reasoning-thinker-2": true,
      "reasoning-thinker-3": true,
    };
    expect(REASONING_EXPAND_GROWTH).toBe(1.45);
    expect(reasoningMax(bought)).toBe(320);
    // Every capacity ends in 0.
    for (let n = 1; n <= 30; n += 1) {
      const purchased = {};
      for (let i = 1; i <= n; i += 1) purchased[`reasoning-expand-${i}`] = true;
      expect(reasoningMax(purchased) % 10).toBe(0);
    }
    expect(reasoningRate(bought)).toBeCloseTo(3 * THINKER_RATE);
    expect(THINKER_RATE).toBeCloseTo(1 / 5);
    expect(autoThinkers(bought)).toBe(3);
  });

  it("ignores the old Effort upgrades", () => {
    expect(reasoningMax({ "effort-max-1": true })).toBe(150);
    expect(reasoningRate({ "effort-gain-1": true })).toBe(0);
  });

  it("prices the first Auto Thinker at 50, each dearer than the last", () => {
    const { thinker } = nextReasoningCards({});
    expect(thinker).toMatchObject({
      id: "reasoning-thinker-1",
      title: "Auto Thinker",
      resource: "knowledge",
      cost: 50,
    });
    const next = nextReasoningCards({ [thinker.id]: true }).thinker;
    expect(next.id).toBe("reasoning-thinker-2");
    expect(next.cost).toBe(80);
  });

  it("prices the first Expand at 600 Knowledge, each dearer than the last", () => {
    let purchased = {};
    let last = 0;
    for (let n = 1; n <= 20; n += 1) {
      const { expand } = nextReasoningCards(purchased);
      expect(expand).toMatchObject({
        id: `reasoning-expand-${n}`,
        number: n,
        title: "Expand Reasoning",
        resource: "knowledge",
      });
      expect(expand.cost).toBeGreaterThan(last);
      last = expand.cost;
      purchased = { ...purchased, [expand.id]: true };
    }
    expect(nextReasoningCards({}).expand).toMatchObject({
      cost: 600,
      desc: "+70 Capacity.",
    });
    expect(nextReasoningCards({ "reasoning-expand-1": true }).expand.cost).toBe(900);
  });

  it("shows an upgrade from 60% of its price, and for good once shown", () => {
    const card = { cost: 1000 };
    expect(reasoningUpgradeShown(card, 599)).toBe(false);
    expect(reasoningUpgradeShown(card, 600)).toBe(true);
    expect(reasoningUpgradeShown(card, 10, true)).toBe(true);
  });

  it("waits a while after an Expand before revealing the next", () => {
    const card = { number: 2, cost: 160 };
    const boughtAt = 1_000_000;
    const at = (knowledge, lastBoughtAt, now) =>
      expandRevealable(card, { knowledge, lastBoughtAt, now });
    expect(at(200, null, boughtAt)).toBe(true);
    expect(at(200, boughtAt, boughtAt + 1000)).toBe(false);
    expect(at(200, boughtAt, boughtAt + EXPAND_COOLDOWN_MS)).toBe(true);
    // The cooldown alone is not enough.
    expect(at(50, boughtAt, boughtAt + EXPAND_COOLDOWN_MS)).toBe(false);
  });

  it("reveals the first Expand once Reasoning reaches 100", () => {
    const card = { number: 1, cost: 160 };
    expect(expandRevealable(card, { knowledge: 10_000, reasoning: 99 })).toBe(false);
    expect(expandRevealable(card, { reasoning: FIRST_EXPAND_REVEAL_REASONING })).toBe(
      true,
    );
    expect(FIRST_EXPAND_REVEAL_REASONING).toBe(100);
  });

  it("fills at the rate and stops at the maximum", () => {
    const game = { reasoning: 90 };
    expect(advanceReasoning(game, 0.5, { rate: 10, max: 100 })).toBe(true);
    expect(game.reasoning).toBe(95);
    advanceReasoning(game, 5, { rate: 10, max: 100 });
    expect(game.reasoning).toBe(100);
    expect(advanceReasoning(game, 1, { rate: 10, max: 100 })).toBe(false);
    expect(advanceReasoning({ reasoning: 0 }, 1, { rate: 0, max: 100 })).toBe(false);
  });

  it("reveals the Auto Thinker once 30 Reasoning is held", () => {
    expect(thinkerRevealable(29)).toBe(false);
    expect(thinkerRevealable(30)).toBe(true);
  });
});
