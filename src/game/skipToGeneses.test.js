import { describe, expect, it } from "vitest";
import { GENESES_SKIP, genesesSkipPurchases, pickSkipCategory } from "./skipToGeneses.js";
import { nextAutoCard } from "../shopCards.js";
import { nextReasoningCards } from "./reasoning.js";
import { categoryLevel } from "./categoryLevels.js";
import { CURRENCIES } from "./currencies.js";
import { WISDOM_CARDS } from "../wisdomCards.js";
import { categoryCurrency } from "./categoryChoices.js";

describe("Skip to Geneses", () => {
  it("buys what a player has when the 5th Reconstruction opens Geneses", () => {
    const items = genesesSkipPurchases({ "door-hint": true });
    expect(items["door-hint"]).toBe(true);
    expect(nextAutoCard(items).id).toBe(`auto-opener-${GENESES_SKIP.autos + 1}`);
    const next = nextReasoningCards(items);
    expect(next.thinker.number).toBe(GENESES_SKIP.thinkers + 1);
    expect(next.expand.number).toBe(GENESES_SKIP.expands + 1);
    for (const { id } of CURRENCIES) expect(categoryLevel(id, items)).toBe(GENESES_SKIP.level);
    const owned = WISDOM_CARDS.filter((card) => items[card.id]);
    expect(owned).toEqual(WISDOM_CARDS.slice(0, 5));
  });

  it("picks the category whose currency is furthest short", () => {
    const byCurrency = (id) =>
      ["radio", "space", "history", "central-asia"].find((c) => categoryCurrency(c)?.id === id);
    const choices = ["culture", "stem", "geography"].map((id) => ({ category: byCurrency(id) }));
    const pick = pickSkipCategory(choices, { culture: 3, stem: 1, geography: 2 });
    expect(categoryCurrency(pick.category).id).toBe("stem");
  });
});
