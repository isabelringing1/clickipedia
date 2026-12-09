import { describe, expect, it } from "vitest";
import topicCatalog from "../../topic-catalog.json";
import {
  ALL_DIFFERENT_CHANCE,
  CATEGORY_START_ARTICLES,
  categoryCurrency,
  rollCategoryChoices,
} from "./categoryChoices.js";

describe("category choices", () => {
  it("has three starting articles for every category", () => {
    for (const { id } of topicCatalog.topics) {
      expect(CATEGORY_START_ARTICLES[id], id).toHaveLength(3);
    }
    expect(Object.keys(CATEGORY_START_ARTICLES)).toHaveLength(
      topicCatalog.topics.length,
    );
  });

  it("never starts a category at an article named after it", () => {
    const words = (text) =>
      text
        .toLowerCase()
        .replace(/[^a-z ]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length >= 5)
        .map((word) => word.slice(0, 6));
    for (const { id, label } of topicCatalog.topics) {
      const labelWords = new Set(words(label));
      for (const title of CATEGORY_START_ARTICLES[id]) {
        const shared = words(title).filter((word) => labelWords.has(word));
        expect(shared, `${title} in ${label}`).toEqual([]);
      }
    }
  });

  it("gives every category a currency", () => {
    expect(categoryCurrency("films").id).toBe("culture");
    expect(categoryCurrency("east-asia").id).toBe("geography");
    expect(categoryCurrency("history").id).toBe("history");
    expect(categoryCurrency("physics").id).toBe("stem");
    expect(categoryCurrency("general")).toBe(null);
  });

  it("offers up to three distinct locked categories", () => {
    const unlocked = new Set(
      topicCatalog.topics.slice(0, -2).map((topic) => topic.id),
    );
    expect(rollCategoryChoices(unlocked)).toHaveLength(2);
    const choices = rollCategoryChoices(new Set(["films"]));
    expect(new Set(choices.map((choice) => choice.category)).size).toBe(3);
    for (const { category, title } of choices) {
      expect(category).not.toBe("films");
      expect(CATEGORY_START_ARTICLES[category]).toContain(title);
    }
  });

  it("mixes currencies: usually all different, otherwise two and one", () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const runs = 4000;
    let allDifferent = 0;
    for (let n = 0; n < runs; n += 1) {
      const choices = rollCategoryChoices(new Set(), { random });
      expect(new Set(choices.map((choice) => choice.category)).size).toBe(3);
      const currencies = new Set(
        choices.map((choice) => categoryCurrency(choice.category).id),
      );
      expect(currencies.size).toBeGreaterThan(1);
      if (currencies.size === 3) allDifferent += 1;
    }
    expect(allDifferent / runs).toBeCloseTo(ALL_DIFFERENT_CHANCE, 1);
  });

  it("falls back to the other mix when the rolled one can't be made", () => {
    // Only Music (Culture) and Biology, Physics (STEM) left: two currencies.
    const unlocked = new Set(
      topicCatalog.topics
        .map((topic) => topic.id)
        .filter((id) => !["music", "biology", "physics"].includes(id)),
    );
    const choices = rollCategoryChoices(unlocked, { random: () => 0 });
    expect(choices.map((choice) => choice.category).sort()).toEqual([
      "biology",
      "music",
      "physics",
    ]);
  });
});
