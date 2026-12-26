import { describe, expect, it } from "vitest";

import {
  autoCard,
  cardForRoom,
  nextAutoCard,
} from "./shopCards.js";
import { shopOffers } from "./Shop.jsx";

const auto = {
  id: "auto-opener-1",
  title: "Auto Opener",
  category: "auto",
  desc: "Opens 1 new article every 5 seconds.",
};

describe("room shop cards", () => {
  it("omits the category name in the General room", () => {
    expect(cardForRoom(auto, "general", "General")).toMatchObject({
      title: "Auto Opener",
      desc: "Opens 1 new article every 5 seconds.",
    });
  });

  it("names topic-room autos after their category", () => {
    expect(cardForRoom(auto, "geographical", "Geographical")).toMatchObject({
      title: "Geographical Auto Opener",
      desc: "Opens 1 new Geographical article every 5 seconds.",
    });
  });

  it("finds the next Auto in a room's purchase chain", () => {
    expect(nextAutoCard({})?.id).toBe("auto-opener-1");
    expect(nextAutoCard({ "auto-opener-1": true })?.id).toBe(
      "auto-opener-2",
    );
  });

  it("continues generating Autos without a level cap", () => {
    const purchased = Object.fromEntries(
      Array.from({ length: 26 }, (_, index) => [
        `auto-opener-${index + 1}`,
        true,
      ]),
    );
    expect(nextAutoCard(purchased)).toMatchObject({
      id: "auto-opener-27",
      title: "Auto Opener",
      prev: "auto-opener-26",
      cost: Math.round(25 * 1.08 ** 24),
    });
  });

  it("describes what an Auto does", () => {
    expect(autoCard(3).desc).toBe("Opens 1 article every 5 seconds.");
  });

  it("calculates every Auto price from its level", () => {
    expect(autoCard(1).cost).toBe(10);
    expect(autoCard(2).cost).toBe(17);
    expect(autoCard(3).cost).toBe(25);
    expect(autoCard(4).cost).toBe(27);
    expect(autoCard(10).cost).toBe(
      Math.round(25 * 1.08 ** 7),
    );
  });
});

describe("Reasoning upgrade offers", () => {
  const offers = (knowledge, revealedReasoning, options = {}) =>
    shopOffers({
      knowledge,
      setKnowledge: () => {},
      setAutos: () => {},
      purchasedItems: {},
      setPurchasedItems: () => {},
      showReasoningUpgrades: true,
      revealedReasoning,
      ...options,
    }).reasoning;

  it("offers only the upgrades revealed", () => {
    expect(offers(100, { thinker: false, expand: false })).toEqual({
      thinker: null,
      expand: null,
    });
    const some = offers(60, { thinker: true, expand: false });
    // Auto Thinker's first price is 50 Knowledge, Expand's 600.
    expect(some.thinker.canBuy).toBe(true);
    expect(some.expand).toBeNull();
    expect(offers(599, { thinker: true, expand: true }).expand.canBuy).toBe(false);
    expect(offers(600, { thinker: true, expand: true }).expand.canBuy).toBe(true);
  });

  it("keeps showing an upgrade once revealed, whatever Knowledge holds", () => {
    const shown = offers(0, { thinker: true, expand: true });
    expect(shown.thinker.canBuy).toBe(false);
    expect(shown.expand.canBuy).toBe(false);
  });

  it("spends Knowledge on an upgrade", () => {
    let knowledge = 150;
    const bought = [];
    let purchased = {};
    const { thinker } = offers(knowledge, { thinker: true, expand: true }, {
      setKnowledge: (update) => {
        knowledge = update(knowledge);
      },
      onReasoningUpgrade: (card) => bought.push(card.id),
      setPurchasedItems: (update) => {
        purchased = update(purchased);
      },
    });
    thinker.buy();
    expect(knowledge).toBe(100);
    expect(bought).toEqual(["reasoning-thinker-1"]);
    expect(purchased).toEqual({ "reasoning-thinker-1": true });
  });
});

describe("Auto offer", () => {
  const offer = (options) =>
    shopOffers({
      articles: 100,
      knowledge: 1e9,
      setKnowledge: () => {},
      setAutos: () => {},
      purchasedItems: {},
      setPurchasedItems: () => {},
      autos: 5,
      autoCapacity: 20,
      ...options,
    }).auto;

  it("offers the first Auto once 5 articles are opened", () => {
    expect(offer({ articles: 4 })).toBeNull();
    expect(offer({ articles: 5 })).not.toBeNull();
  });

  it("can't be bought in a full room, even with space elsewhere", () => {
    expect(offer({}).canBuy).toBe(true);
    expect(offer({ roomFull: true }).canBuy).toBe(false);
  });
});
