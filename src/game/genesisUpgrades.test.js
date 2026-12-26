import { describe, expect, it } from "vitest";
import {
  GENESIS_UPGRADE_KINDS,
  MASTERY_COST_FIRST,
  nextGenesisUpgrade,
  skillBudget,
  startPopulation,
} from "./genesisUpgrades.js";

describe("Geneses upgrades", () => {
  it("sells only Masteries", () => {
    expect(GENESIS_UPGRADE_KINDS).toEqual(["mastery"]);
  });

  it("adds 10 skills and 10 Population with each Mastery, without end", () => {
    const bought = {};
    const budgets = [skillBudget(bought)];
    const populations = [startPopulation(bought)];
    for (let n = 1; n <= 100; n++) {
      const card = nextGenesisUpgrade("mastery", bought);
      expect(card.title).toBe(`Mastery ${n}`);
      bought[card.id] = true;
      budgets.push(skillBudget(bought));
      populations.push(startPopulation(bought));
    }
    expect(budgets.slice(0, 5)).toEqual([10, 20, 30, 40, 50]);
    expect(populations.slice(0, 5)).toEqual([10, 20, 30, 40, 50]);
    expect(budgets[100]).toBe(1010);
    expect(nextGenesisUpgrade("mastery", bought).title).toBe("Mastery 101");
  });

  it("prices each one dearer than the last", () => {
    expect(nextGenesisUpgrade("mastery", {}).cost).toBe(MASTERY_COST_FIRST);
    const bought = {};
    let last = 0;
    for (let n = 1; n <= 200; n++) {
      const card = nextGenesisUpgrade("mastery", bought);
      expect(card.cost).toBeGreaterThan(last);
      last = card.cost;
      bought[card.id] = true;
    }
  });
});
