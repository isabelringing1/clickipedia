import { describe, expect, it } from "vitest";

import {
  VITAL_ARTICLE_SEQUENCES,
  getTempVitalArticleSequence,
  getVitalArticleSequence,
} from "./vitalArticleSequences.js";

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

  it("does not interrupt vital articles without materials", () => {
    expect(getVitalArticleSequence("Science")).toBeNull();
    expect(VITAL_ARTICLE_SEQUENCES.Science).toBeUndefined();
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
