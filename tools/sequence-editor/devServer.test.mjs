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

describe("sequence editor image fetching", () => {
  it("only fetches Wikimedia files into the sequence folders", async () => {
    const { imageTarget } = await import("./devServer.mjs");
    expect(
      imageTarget({
        url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg",
        dir: "human-history",
        name: "x.jpg",
      }),
    ).toEqual({
      url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/X.jpg",
      relative: "vital-sequences/human-history/x.jpg",
    });
    expect(imageTarget({ url: "https://example.com/x.jpg", dir: "human", name: "x.jpg" }).error).toBeTruthy();
    expect(
      imageTarget({ url: "https://upload.wikimedia.org/x.jpg", dir: "../src", name: "x.jpg" }).error,
    ).toBeTruthy();
    expect(
      imageTarget({ url: "https://upload.wikimedia.org/x.jpg", dir: "human", name: "../x.jpg" }).error,
    ).toBeTruthy();
  });
});
