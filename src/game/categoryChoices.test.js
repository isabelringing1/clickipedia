import { describe, expect, it } from "vitest";
import topicCatalog from "../../topic-catalog.json";
import {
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

  it("offers three different currencies while three have locked categories", () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    // Every Culture category but Music unlocked: Culture still has one left.
    const allButMusic = new Set(
      topicCatalog.topics
        .map((topic) => topic.id)
        .filter((id) => categoryCurrency(id)?.id === "culture" && id !== "music"),
    );
    for (const unlocked of [new Set(), new Set(["films"]), allButMusic]) {
      for (let n = 0; n < 500; n += 1) {
        const choices = rollCategoryChoices(unlocked, { random });
        expect(new Set(choices.map((choice) => choice.category)).size).toBe(3);
        const currencies = new Set(
          choices.map((choice) => categoryCurrency(choice.category).id),
        );
        expect(currencies.size).toBe(3);
      }
    }
  });

  it("offers three different currencies even when another room offers some", () => {
    // STEM and Geography categories are all offered by another room.
    const exclude = new Set(
      topicCatalog.topics
        .map((topic) => topic.id)
        .filter((id) => ["stem", "geography"].includes(categoryCurrency(id)?.id)),
    );
    const choices = rollCategoryChoices(new Set(["films", "physics", "east-asia", "history"]), {
      exclude,
    });
    const currencies = new Set(
      choices.map((choice) => categoryCurrency(choice.category).id),
    );
    expect(currencies.size).toBe(3);
  });

  it("always offers the currencies the player has no category of", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const currenciesOf = (choices) =>
      new Set(choices.map((choice) => categoryCurrency(choice.category).id));
    for (let n = 0; n < 500; n += 1) {
      // Culture owned: Geography, H&S and STEM are all offered.
      expect(
        [...currenciesOf(rollCategoryChoices(new Set(["general", "films"]), { random }))].sort(),
      ).toEqual(["geography", "history", "stem"]);
      // Culture and STEM owned: Geography and H&S are both offered.
      const two = currenciesOf(
        rollCategoryChoices(new Set(["films", "physics"]), { random }),
      );
      expect(two.has("geography") && two.has("history")).toBe(true);
      // Only H&S missing.
      expect(
        currenciesOf(
          rollCategoryChoices(new Set(["films", "physics", "east-asia"]), {
            random,
          }),
        ).has("history"),
      ).toBe(true);
    }
  });

  it("offers a missing currency even when another room offers its categories", () => {
    const unlocked = new Set(["films", "physics", "east-asia"]);
    const historyIds = topicCatalog.topics
      .map((topic) => topic.id)
      .filter((id) => categoryCurrency(id)?.id === "history");
    const choices = rollCategoryChoices(unlocked, {
      exclude: new Set(historyIds),
    });
    expect(
      choices.some((choice) => categoryCurrency(choice.category).id === "history"),
    ).toBe(true);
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
