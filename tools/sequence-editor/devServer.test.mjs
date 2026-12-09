import { describe, expect, it } from "vitest";

import sequences from "../../src/vitalArticleSequences.json" with { type: "json" };
import { validateSequences } from "./devServer.mjs";

describe("sequence editor save validation", () => {
  it("accepts the saved sequences", () => {
    expect(validateSequences(sequences)).toBeNull();
  });

  it("rejects duplicate ids", () => {
    const layout = { top: "0%" };
    expect(
      validateSequences({
        Human: [
          { id: "a", type: "quote", layout },
          { id: "a", type: "image", layout },
        ],
      }),
    ).toMatch(/two items/);
  });
});
