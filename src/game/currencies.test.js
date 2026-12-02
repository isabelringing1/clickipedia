import { describe, expect, it } from "vitest";

import topicCatalog from "../../topic-catalog.json";
import { CURRENCY_BY_TOPIC_INDEX, emptyCurrencies } from "./currencies.js";

const currencyOf = (id) =>
  CURRENCY_BY_TOPIC_INDEX[topicCatalog.topics.findIndex((topic) => topic.id === id)];

describe("category currencies", () => {
  it("gives every topic room the currency of its column", () => {
    const unmapped = topicCatalog.topics.filter(
      (_, index) => !CURRENCY_BY_TOPIC_INDEX[index],
    );
    expect(unmapped).toEqual([]);
    expect(currencyOf("architecture")).toBe("culture");
    expect(currencyOf("east-asia")).toBe("geography");
    expect(currencyOf("history")).toBe("history");
    expect(currencyOf("physics")).toBe("stem");
  });

  it("starts every currency at zero", () => {
    expect(emptyCurrencies()).toEqual({
      culture: 0,
      geography: 0,
      history: 0,
      stem: 0,
    });
  });
});
