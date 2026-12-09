import { describe, expect, it } from "vitest";

import { CURRENCIES } from "./game/currencies.js";
import {
  WISDOM_CARDS,
  canAffordCurrencies,
  nextWisdomCards,
} from "./wisdomCards.js";

const currencyIds = new Set(CURRENCIES.map(({ id }) => id));

describe("Wisdom shop entries", () => {
  it("has 50 distinct entries priced only in category currencies", () => {
    expect(WISDOM_CARDS).toHaveLength(50);
    expect(new Set(WISDOM_CARDS.map((card) => card.id)).size).toBe(50);
    for (const card of WISDOM_CARDS) {
      const entries = Object.entries(card.cost);
      expect(entries.length).toBeGreaterThan(0);
      for (const [currency, amount] of entries) {
        expect(currencyIds.has(currency)).toBe(true);
        expect(Number.isInteger(amount) && amount > 0).toBe(true);
      }
    }
  });

  it("offers at most two at a time, in list order", () => {
    const [first, second, third] = WISDOM_CARDS;
    expect(nextWisdomCards({})).toEqual([first, second]);
    expect(nextWisdomCards({ [first.id]: true })).toEqual([second, third]);
    expect(nextWisdomCards({}, 1)).toEqual([first]);
    expect(nextWisdomCards({}, 0)).toEqual([]);
    const allBought = Object.fromEntries(
      WISDOM_CARDS.map((card) => [card.id, true]),
    );
    expect(nextWisdomCards(allBought)).toEqual([]);
  });

  it("raises the Inspiration cost with every entry", () => {
    const costs = WISDOM_CARDS.map((card) => card.inspiration);
    expect(costs[0]).toBe(500);
    for (let i = 1; i < costs.length; i += 1) {
      expect(costs[i]).toBeGreaterThan(costs[i - 1]);
    }
  });

  it("names a Wikipedia article for every entry", () => {
    expect(WISDOM_CARDS.find((card) => card.skill === "The Wheel").article).toBe(
      "Wheel",
    );
    expect(WISDOM_CARDS.find((card) => card.skill === "Cinema").article).toBe(
      "Film",
    );
  });

  it("checks every currency in a cost", () => {
    const cost = { stem: 100, history: 20 };
    expect(canAffordCurrencies(cost, { stem: 100, history: 20 })).toBe(true);
    expect(canAffordCurrencies(cost, { stem: 500, history: 19 })).toBe(false);
    expect(canAffordCurrencies(cost, {})).toBe(false);
  });
});
