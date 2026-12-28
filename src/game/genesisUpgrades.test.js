import { describe, expect, it } from "vitest";
import {
  GENESIS_UPGRADE_KINDS,
  MASTERY_COST_FIRST,
  SETTLERS_COST_FIRST,
  TRAINING_COST_FIRST,
  cheapestFirstUpgradeCost,
  nextGenesisUpgrade,
  skillBudget,
  startPopulation,
} from "./genesisUpgrades.js";

describe("Geneses upgrades", () => {
  it("sells Training and Settlers", () => {
    expect(GENESIS_UPGRADE_KINDS).toEqual(["training", "settlers"]);
    expect(cheapestFirstUpgradeCost()).toBe(Math.min(TRAINING_COST_FIRST, SETTLERS_COST_FIRST));
  });

  it("adds 10 skills with each Training and 10 Population with each Settlers, without end", () => {
    const bought = {};
    const budgets = [skillBudget(bought)];
    const populations = [startPopulation(bought)];
    for (let n = 1; n <= 100; n++) {
      const card = nextGenesisUpgrade("training", bought);
      expect(card.title).toBe("Train");
      expect(card.number).toBe(n);
      bought[card.id] = true;
      budgets.push(skillBudget(bought));
      populations.push(startPopulation(bought));
    }
    expect(budgets.slice(0, 5)).toEqual([10, 20, 30, 40, 50]);
    expect(budgets[100]).toBe(1010);
    expect(new Set(populations)).toEqual(new Set([10]));
    expect(nextGenesisUpgrade("training", bought).number).toBe(101);

    const settled = {};
    for (let n = 1; n <= 4; n++) settled[nextGenesisUpgrade("settlers", settled).id] = true;
    expect(startPopulation(settled)).toBe(50);
    expect(skillBudget(settled)).toBe(10);
  });

  it("still counts the Masteries an older save bought, for both", () => {
    const bought = { "genesis-mastery-1": true, "genesis-mastery-2": true, "genesis-training-1": true };
    expect(skillBudget(bought)).toBe(40);
    expect(startPopulation(bought)).toBe(30);
    expect(nextGenesisUpgrade("mastery", {}).cost).toBe(MASTERY_COST_FIRST);
  });

  it("prices each card of a line dearer than the last", () => {
    expect(nextGenesisUpgrade("training", {}).cost).toBe(TRAINING_COST_FIRST);
    expect(nextGenesisUpgrade("settlers", {}).cost).toBe(SETTLERS_COST_FIRST);
    for (const kind of GENESIS_UPGRADE_KINDS) {
      const bought = {};
      let last = 0;
      for (let n = 1; n <= 200; n++) {
        const card = nextGenesisUpgrade(kind, bought);
        expect(card.cost).toBeGreaterThan(last);
        last = card.cost;
        bought[card.id] = true;
      }
    }
  });
});
