import { describe, expect, it } from "vitest";
import {
  VITAL_ARTICLE_COSTS,
  VITAL_ARTICLE_COUNT,
  productionMultiplier,
  understoodCount,
  vitalArticleCost,
} from "./vitalArticles.js";
import { WISDOM_CARDS } from "../wisdomCards.js";

describe("Vital Articles", () => {
  it("prices one cost per article, never falling", () => {
    expect(VITAL_ARTICLE_COSTS).toHaveLength(VITAL_ARTICLE_COUNT);
    for (let i = 1; i < VITAL_ARTICLE_COSTS.length; i += 1) {
      expect(VITAL_ARTICLE_COSTS[i]).toBeGreaterThanOrEqual(VITAL_ARTICLE_COSTS[i - 1]);
    }
  });

  it("starts at 10 and grows about ×1.3 each", () => {
    expect(VITAL_ARTICLE_COSTS[0]).toBe(10);
    for (let i = 1; i < VITAL_ARTICLE_COSTS.length; i += 1) {
      const growth = VITAL_ARTICLE_COSTS[i] / VITAL_ARTICLE_COSTS[i - 1];
      expect(growth).toBeGreaterThan(1.2);
      expect(growth).toBeLessThan(1.4);
    }
  });

  it("costs a little less in all than the Wisdom the timeline grants", () => {
    const total = VITAL_ARTICLE_COSTS.reduce((sum, cost) => sum + cost, 0);
    const granted = WISDOM_CARDS.reduce((sum, card) => sum + card.wisdom, 0);
    expect(total).toBeLessThanOrEqual(granted);
    expect(total).toBeGreaterThan(granted * 0.85);
  });

  it("comes within reach about every five Wisdom cards", () => {
    let held = 0;
    let next = 0;
    const reachedAt = [];
    WISDOM_CARDS.forEach((card, index) => {
      held += card.wisdom;
      while (next < VITAL_ARTICLE_COSTS.length && held >= VITAL_ARTICLE_COSTS[next]) {
        held -= VITAL_ARTICLE_COSTS[next];
        next += 1;
        reachedAt.push(index + 1);
      }
    });
    expect(reachedAt).toHaveLength(VITAL_ARTICLE_COUNT);
    reachedAt.forEach((card, i) => expect(Math.abs(card - 5 * (i + 1))).toBeLessThanOrEqual(2));
  });

  it("asks the price for how many are understood", () => {
    expect(vitalArticleCost(0)).toBe(VITAL_ARTICLE_COSTS[0]);
    expect(vitalArticleCost(9)).toBe(VITAL_ARTICLE_COSTS[9]);
    expect(vitalArticleCost(20)).toBe(VITAL_ARTICLE_COSTS[9]);
  });

  it("compounds 10% a Vital Article understood", () => {
    expect(productionMultiplier({})).toBe(1);
    expect(productionMultiplier(undefined)).toBe(1);
    expect(productionMultiplier({ Human: true, Life: true })).toBeCloseTo(1.21);
    expect(understoodCount({ Human: true, Life: false })).toBe(1);
  });
});
