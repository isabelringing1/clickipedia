import { describe, expect, it } from "vitest";
import {
  VITAL_ARTICLE_COSTS,
  VITAL_ARTICLE_COUNT,
  VITAL_ARTICLE_BOOST_TEXT,
  VITAL_ARTICLE_MULTIPLIER,
  productionMultiplier,
  understoodCount,
  vitalArticleCost,
} from "./vitalArticles.js";
import { GENESIS_UPGRADE_KINDS, nextGenesisUpgrade } from "./genesisUpgrades.js";

describe("Vital Articles", () => {
  it("prices one cost per article, never falling", () => {
    expect(VITAL_ARTICLE_COSTS).toHaveLength(VITAL_ARTICLE_COUNT);
    for (let i = 1; i < VITAL_ARTICLE_COSTS.length; i += 1) {
      expect(VITAL_ARTICLE_COSTS[i]).toBeGreaterThanOrEqual(VITAL_ARTICLE_COSTS[i - 1]);
    }
  });

  it("starts above the first Geneses upgrade and climbs steeply to the last", () => {
    expect(VITAL_ARTICLE_COSTS[0]).toBe(390);
    for (const kind of GENESIS_UPGRADE_KINDS) {
      expect(VITAL_ARTICLE_COSTS[0]).toBeGreaterThan(nextGenesisUpgrade(kind, {}).cost);
    }
    expect(VITAL_ARTICLE_COSTS[VITAL_ARTICLE_COSTS.length - 1]).toBe(35000);
    for (let i = 1; i < VITAL_ARTICLE_COSTS.length; i += 1) {
      const growth = VITAL_ARTICLE_COSTS[i] / VITAL_ARTICLE_COSTS[i - 1];
      expect(growth).toBeGreaterThanOrEqual(1.4);
      expect(growth).toBeLessThanOrEqual(2.25);
    }
  });

  it("asks the price for how many are understood", () => {
    expect(vitalArticleCost(0)).toBe(VITAL_ARTICLE_COSTS[0]);
    expect(vitalArticleCost(9)).toBe(VITAL_ARTICLE_COSTS[9]);
    expect(vitalArticleCost(20)).toBe(VITAL_ARTICLE_COSTS[9]);
  });

  it("boosts rates +50% for each Vital Article understood", () => {
    expect(VITAL_ARTICLE_MULTIPLIER).toBe(1.5);
    expect(VITAL_ARTICLE_BOOST_TEXT).toBe("Boost Autos +50%");
    expect(productionMultiplier({})).toBe(1);
    expect(productionMultiplier(undefined)).toBe(1);
    expect(productionMultiplier({ Human: true, Life: true })).toBe(2.25);
    expect(understoodCount({ Human: true, Life: false })).toBe(1);
  });
});
