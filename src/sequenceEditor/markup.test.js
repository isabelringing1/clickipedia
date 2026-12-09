import { describe, expect, it } from "vitest";

import sequences from "../vitalArticleSequences.json";
import { moveItem, orderLayout, uniqueId } from "./layout.js";
import {
  parseInline,
  parseParagraphs,
  serializeInline,
  serializeParagraphs,
} from "./markup.js";

function mergeRuns(parts) {
  const merged = [];
  for (const part of typeof parts === "string" ? [{ text: parts }] : parts) {
    const last = merged.at(-1);
    if (last && last.style === part.style) {
      last.text += part.text;
    } else {
      merged.push({ ...part });
    }
  }
  return merged.map((part) => (part.style ? part : { text: part.text }));
}

describe("sequence editor markup", () => {
  it("parses links, strong and emphasis", () => {
    expect(parseInline("A [[link]], **bold** and *it*.")).toEqual([
      { text: "A " },
      { text: "link", style: "link" },
      { text: ", " },
      { text: "bold", style: "strong" },
      { text: " and " },
      { text: "it", style: "emphasis" },
      { text: "." },
    ]);
  });

  it("splits paragraphs on blank lines", () => {
    expect(parseParagraphs("One\n\n  \nTwo [[x]]")).toEqual([
      [{ text: "One" }],
      [{ text: "Two " }, { text: "x", style: "link" }],
    ]);
  });

  it("round-trips every saved quote and caption", () => {
    for (const items of Object.values(sequences)) {
      for (const item of items) {
        if (item.paragraphs) {
          const again = parseParagraphs(serializeParagraphs(item.paragraphs));
          expect(again.map(mergeRuns)).toEqual(item.paragraphs.map(mergeRuns));
        }
        if (item.caption) {
          const again = parseInline(serializeInline(item.caption));
          expect(mergeRuns(again)).toEqual(mergeRuns(item.caption));
        }
      }
    }
  });
});

describe("sequence editor layout helpers", () => {
  it("reorders items", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("orders layout keys", () => {
    expect(Object.keys(orderLayout({ width: "1%", rotate: "1deg", left: "2%", top: "3%" }))).toEqual(
      ["top", "left", "width", "rotate"],
    );
  });

  it("makes unique ids", () => {
    expect(uniqueId([{ id: "quote" }, { id: "quote-2" }], "quote")).toBe("quote-3");
    expect(uniqueId([], "quote")).toBe("quote");
  });
});
