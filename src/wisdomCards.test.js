import { describe, expect, it } from "vitest";

import { CURRENCIES } from "./game/currencies.js";
import {
  WISDOM_CARDS,
  canAffordCurrencies,
  nextWisdomCards,
  cardVerbs,
  timelineName,
} from "./wisdomCards.js";
import { cardEra, ERAS } from "./game/civilization.js";

const currencyIds = new Set(CURRENCIES.map(({ id }) => id));

describe("Wisdom shop entries", () => {
  it("has 30 distinct entries priced only in category currencies", () => {
    expect(WISDOM_CARDS).toHaveLength(30);
    expect(new Set(WISDOM_CARDS.map((card) => card.id)).size).toBe(30);
    for (const card of WISDOM_CARDS) {
      const entries = Object.entries(card.cost);
      expect(entries.length).toBeGreaterThan(0);
      for (const [currency, amount] of entries) {
        expect(currencyIds.has(currency)).toBe(true);
        expect(Number.isInteger(amount) && amount > 0).toBe(true);
      }
    }
  });

  it("lists entries in chronological order, cheapest first", () => {
    const total = (card) => Object.values(card.cost).reduce((a, b) => a + b, 0);
    for (let i = 1; i < WISDOM_CARDS.length; i += 1) {
      expect(WISDOM_CARDS[i].year).toBeGreaterThanOrEqual(WISDOM_CARDS[i - 1].year);
      expect(total(WISDOM_CARDS[i])).toBeGreaterThan(total(WISDOM_CARDS[i - 1]));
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

  it("asks no Reasoning for the first two, then raises it with every entry", () => {
    const costs = WISDOM_CARDS.map((card) => card.reasoning);
    expect(costs.slice(0, 3)).toEqual([0, 0, 50]);
    expect(costs[costs.length - 1]).toBe(30_000);
    for (let i = 3; i < costs.length; i += 1) {
      expect(costs[i]).toBeGreaterThan(costs[i - 1]);
    }
  });

  it("grants a Knowledge reward that never falls", () => {
    const rewards = WISDOM_CARDS.map((card) => card.knowledge);
    expect(rewards[0]).toBe(1000);
    expect(rewards[rewards.length - 1]).toBe(200_000);
    for (let i = 1; i < rewards.length; i += 1) {
      expect(rewards[i]).toBeGreaterThanOrEqual(rewards[i - 1]);
    }
  });

  it("names a Wikipedia article for every entry", () => {
    expect(WISDOM_CARDS.find((card) => card.skill === "The Wheel").article).toBe(
      "Wheel",
    );
    expect(WISDOM_CARDS.find((card) => card.skill === "Space Travel").article).toBe(
      "Spaceflight",
    );
  });

  it("names the timeline Extrapolations once the Modern Era's last entry is bought", () => {
    const index = WISDOM_CARDS.findIndex((card) => card.skill === "Space Travel");
    const modern = ERAS.findIndex((era) => era.id === "modern");
    expect(cardEra(index)).toBe(modern);
    expect(cardEra(index + 1)).toBe(modern + 1);
    const before = Object.fromEntries(
      WISDOM_CARDS.slice(0, index).map((card) => [card.id, true]),
    );
    expect(timelineName({})).toBe("Reconstructions");
    expect(timelineName(before)).toBe("Reconstructions");
    expect(timelineName({ ...before, [WISDOM_CARDS[index].id]: true })).toBe("Extrapolations");
  });

  it("words the entries after the Modern Era as Extrapolations", () => {
    const index = WISDOM_CARDS.findIndex((card) => card.skill === "Space Travel");
    WISDOM_CARDS.forEach((card, i) => expect(card.future).toBe(i > index));
    expect(cardVerbs(WISDOM_CARDS[index])).toEqual({ verb: "Reconstruct", done: "Reconstructed" });
    expect(cardVerbs(WISDOM_CARDS[index + 1])).toEqual({ verb: "Extrapolate", done: "Extrapolated" });
  });

  it("checks every currency in a cost", () => {
    const cost = { stem: 100, history: 20 };
    expect(canAffordCurrencies(cost, { stem: 100, history: 20 })).toBe(true);
    expect(canAffordCurrencies(cost, { stem: 500, history: 19 })).toBe(false);
    expect(canAffordCurrencies(cost, {})).toBe(false);
  });
});
