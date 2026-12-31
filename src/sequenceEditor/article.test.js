import { describe, expect, it } from "vitest";

import {
  defaultArticleLink,
  localImageName,
  parseArticleLink,
  slugify,
  tidyRuns,
} from "./article.js";

describe("article links", () => {
  it("reads pasted article links and bare titles", () => {
    expect(parseArticleLink("https://en.wikipedia.org/wiki/Human")).toEqual({
      lang: "en",
      title: "Human",
      section: null,
    });
    expect(parseArticleLink("https://en.m.wikipedia.org/wiki/Human_history#Ancient_history")).toEqual({
      lang: "en",
      title: "Human history",
      section: "Ancient_history",
    });
    expect(parseArticleLink("https://de.wikipedia.org/wiki/Mensch").lang).toBe("de");
    expect(parseArticleLink("https://en.wikipedia.org/w/index.php?title=Earth").title).toBe("Earth");
    expect(parseArticleLink("Life").title).toBe("Life");
    expect(parseArticleLink("https://en.wikipedia.org/wiki/File:X.jpg")).toBeNull();
    expect(parseArticleLink("https://example.com/wiki/Human")).toBeNull();
  });

  it("knows each vital article's page", () => {
    expect(defaultArticleLink("Human History")).toBe("https://en.wikipedia.org/wiki/Human_history");
    expect(defaultArticleLink("Science")).toBe("https://en.wikipedia.org/wiki/Science");
  });
});

describe("clipped text", () => {
  it("merges runs and tidies whitespace", () => {
    expect(
      tidyRuns([
        { text: "  Humans", style: "strong" },
        { text: " (", style: null },
        { text: "Homo", style: "emphasis" },
        { text: " sapiens", style: "emphasis" },
        { text: ") are ", style: null },
        { text: "primates", style: "link" },
        { text: " ", style: null },
        { text: ".\n", style: null },
      ]),
    ).toEqual([
      { text: "Humans", style: "strong" },
      { text: " (" },
      { text: "Homo sapiens", style: "emphasis" },
      { text: ") are " },
      { text: "primates", style: "link" },
      { text: "." },
    ]);
  });

  it("names ids and image files", () => {
    expect(slugify("Humans (Homo sapiens) are the most", 4)).toBe("humans-homo-sapiens-are");
    expect(
      localImageName(
        "Akha couple – Thailand.svg",
        "https://upload.wikimedia.org/x/1280px-Akha_couple.svg.png",
      ),
    ).toBe("akha-couple-thailand.png");
  });
});
