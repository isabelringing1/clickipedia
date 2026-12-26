import { describe, expect, it } from "vitest";
import {
  categoryLevel,
  categoryOutput,
  levelOutput,
  nextLevelCard,
} from "./categoryLevels.js";
import { REASONING_START_MAX } from "./reasoning.js";

const culture = { id: "culture", name: "Culture" };

describe("category levels", () => {
  it("starts at Lvl 1 and counts levels bought", () => {
    expect(categoryLevel("culture", {})).toBe(1);
    expect(
      categoryLevel("culture", { "level-culture-2": true, "level-culture-3": true }),
    ).toBe(3);
  });

  it("offers the next level for rising Reasoning", () => {
    const first = nextLevelCard(culture, {});
    expect(first).toMatchObject({
      id: "level-culture-2",
      title: "Lvl Up",
      desc: "+1→2 Culture every 100 articles",
    });
    const second = nextLevelCard(culture, { [first.id]: true });
    expect(second.desc).toBe("+2→3 Culture every 100 articles");
    expect(first.reasoning).toBe(105);
    expect(second.reasoning).toBe(152);
    // Lvl 3 needs an Expand: it costs more than the starting capacity.
    expect(second.reasoning).toBeGreaterThan(REASONING_START_MAX);
  });

  it("earns about ×1.4 more a level, at least one more, in whole numbers", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(levelOutput)).toEqual([
      1, 2, 3, 4, 5, 6, 8, 11, 15, 21,
    ]);
    expect(categoryOutput("culture", { "level-culture-2": true })).toBe(2);
    expect(categoryOutput("culture", {})).toBe(1);
  });
});
