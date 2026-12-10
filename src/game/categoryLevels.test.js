import { describe, expect, it } from "vitest";
import { categoryLevel, nextLevelCard } from "./categoryLevels.js";

const culture = { id: "culture", name: "Culture" };

describe("category levels", () => {
  it("starts at Lvl 1 and counts levels bought", () => {
    expect(categoryLevel("culture", {})).toBe(1);
    expect(
      categoryLevel("culture", { "level-culture-2": true, "level-culture-3": true }),
    ).toBe(3);
  });

  it("offers the next level for rising Effort", () => {
    const first = nextLevelCard(culture, {});
    expect(first).toMatchObject({
      id: "level-culture-2",
      title: "+1 Culture Lvl",
      desc: "+2 Culture every 100 articles",
    });
    const second = nextLevelCard(culture, { [first.id]: true });
    expect(second.desc).toBe("+3 Culture every 100 articles");
    expect(second.effort).toBeGreaterThan(first.effort);
  });
});
