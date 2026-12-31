import { describe, expect, it } from "vitest";

import {
  VITAL_ARTICLE_SEQUENCES,
  getTempVitalArticleSequence,
  getVitalArticleSequence,
} from "./vitalArticleSequences.js";
import { VITAL_ARTICLES } from "./vitalArticleList.js";

describe("vital article sequences", () => {
  it("defines the ordered Human prototype", () => {
    const sequence = getVitalArticleSequence("Human");
    expect(sequence).toHaveLength(15);
    expect(sequence.map((item) => item.id)).toEqual([
      "human-introduction",
      "akha-couple",
      "curiosity",
      "neowise",
      "human-mind",
      "childbirth",
      "children",
      "genetic-similarity",
      "hair-colors",
      "hunter-gatherers",
      "lucy-skeleton",
      "environmental-destruction",
      "bison-skulls",
      "adaptability",
      "family-love",
    ]);
    expect(sequence.filter((item) => item.type === "image")).toHaveLength(7);
  });

  it("has a sequence for every vital article", () => {
    expect(Object.keys(VITAL_ARTICLE_SEQUENCES).sort()).toEqual(
      VITAL_ARTICLES.map((article) => article.label).sort(),
    );
    expect(getVitalArticleSequence("Science")).toHaveLength(3);
    expect(getVitalArticleSequence("Nonexistent")).toBeNull();
  });

  it("builds a three-box Temp placeholder", () => {
    const sequence = getTempVitalArticleSequence("Science");
    expect(sequence).toHaveLength(3);
    for (const item of sequence) {
      expect(item.type).toBe("quote");
      expect(item.paragraphs).toEqual([[{ text: "Temp" }]]);
    }
  });
});
