import { describe, expect, it, vi } from "vitest";

import { isPassageArticle } from "./passageQuest.js";

describe("Door quest passage matching", () => {
  it.each([
    "Bridge",
    "Door",
    "Gate",
    "Tunnel",
    "Portal (architecture)",
    "Hallway",
    "door",
  ])(
    "accepts the singular page %s",
    async (title) => {
      const getCategoryParents = vi.fn();
      expect(
        await isPassageArticle(title, [], { getCategoryParents }),
      ).toBe(true);
      expect(getCategoryParents).not.toHaveBeenCalled();
    },
  );

  it.each(["Bridges", "Doors", "Gates", "Types of gates", "Tunnels"])(
    "accepts direct members of Category:%s",
    async (category) => {
      expect(await isPassageArticle("Example", [category])).toBe(true);
    },
  );

  it("accepts pages in nested subcategories", async () => {
    const parents = {
      "Railway tunnels in France": ["Railway tunnels by country"],
      "Railway tunnels by country": ["Railway tunnels"],
      "Railway tunnels": ["Tunnels"],
    };
    const getCategoryParents = vi.fn(
      async (category) => parents[category] ?? [],
    );

    expect(
      await isPassageArticle("Example", ["Railway tunnels in France"], {
        getCategoryParents,
      }),
    ).toBe(true);
  });

  it("accepts the Golden Gate Bridge through bridge categories", async () => {
    const parents = {
      "Suspension bridges in California": [
        "Suspension bridges in the United States",
      ],
      "Suspension bridges in the United States": [
        "Suspension bridges by country",
      ],
      "Suspension bridges by country": ["Suspension bridges"],
      "Suspension bridges": ["Bridges by structural type"],
      "Bridges by structural type": ["Bridges"],
    };
    const getCategoryParentsBatch = vi.fn(async (categories) =>
      categories.flatMap((category) => parents[category] ?? []),
    );

    expect(
      await isPassageArticle(
        "Golden Gate Bridge",
        ["Suspension bridges in California"],
        { getCategoryParentsBatch },
      ),
    ).toBe(true);
  });

  it("checks each category level in one batch", async () => {
    const parents = {
      "French architecture": ["Architecture by country", "Buildings"],
      Buildings: ["Architectural elements"],
      "Architectural elements": ["Doors"],
    };
    const getCategoryParentsBatch = vi.fn(async (categories) =>
      categories.flatMap((category) => parents[category] ?? []),
    );

    expect(
      await isPassageArticle("Example", ["French architecture"], {
        getCategoryParentsBatch,
      }),
    ).toBe(true);
    expect(getCategoryParentsBatch).toHaveBeenCalledTimes(3);
    expect(getCategoryParentsBatch).toHaveBeenNthCalledWith(2, [
      "Architecture by country",
      "Buildings",
    ]);
  });

  it("rejects unrelated category trees and stops at cycles", async () => {
    const getCategoryParents = vi.fn(async (category) =>
      category === "A" ? ["B"] : ["A"],
    );
    expect(
      await isPassageArticle("Window", ["A"], { getCategoryParents }),
    ).toBe(false);
    expect(getCategoryParents).toHaveBeenCalledTimes(2);
  });
});
