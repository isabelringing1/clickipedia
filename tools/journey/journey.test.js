import { describe, expect, it } from "vitest";
import { GAME_OVERRIDES, defaultRules, withOverrides } from "./rules.js";
import { prices, simulate } from "./engine.js";
import { PROFILE_BY_ID } from "./profiles.js";
import { deps, runJourney } from "./journey.js";
import { WISDOM_CARDS } from "../../src/wisdomCards.js";
import { nextReasoningCards, reasoningMax } from "../../src/game/reasoning.js";
import { nextLevelCard } from "../../src/game/categoryLevels.js";
import { CURRENCIES } from "../../src/game/currencies.js";
import {
  GENESIS_SKILLS,
  SKILL_PRICE,
  SKILL_PRICE_BY_ERA,
  WISDOM_PAYOUT_BY_ERA,
} from "../../src/game/civilization.js";
import { nextRoomCost } from "../../src/game/autoRooms.js";
import { nextGenesisUpgrade } from "../../src/game/genesisUpgrades.js";

// The game as it was before Geneses, which the model can still play.
// The game as it is (the model's defaults read its constants) and as it
// was before Geneses.
const gameRules = () => defaultRules();
const preGenesesRules = () => withOverrides(defaultRules(), GAME_OVERRIDES);

describe("journey rules", () => {
  it("prices every Wisdom card as the game does", () => {
    const price = prices(gameRules());
    WISDOM_CARDS.forEach((card, i) => {
      expect(price.card(i).reasoning).toBe(card.reasoning);
      expect(price.card(i).cost).toEqual(card.cost);
    });
  });

  it("prices every room as the game does, steep and then flat", () => {
    const price = prices(gameRules());
    for (let rooms = 1; rooms <= 64; rooms += 1) {
      expect(price.room(rooms)).toBe(nextRoomCost(rooms));
    }
  });

  it("prices Expands, Auto Thinkers and levels as the game does", () => {
    const price = prices(gameRules());
    const purchased = {};
    const stem = CURRENCIES.find((c) => c.id === "stem");
    for (let n = 0; n < 20; n += 1) {
      const next = nextReasoningCards(purchased);
      expect(price.expand(n)).toBe(next.expand.cost);
      expect(price.thinker(n)).toBe(next.thinker.cost);
      expect(price.reasoningMax(n)).toBe(reasoningMax(purchased));
      expect(price.level(n)).toBe(nextLevelCard(stem, purchased).reasoning);
      purchased[next.expand.id] = true;
      purchased[next.thinker.id] = true;
      purchased[`level-stem-${n + 2}`] = true;
    }
  });

  it("plays Geneses by the game's skills and upgrades", () => {
    const g = defaultRules().geneses;
    expect(g.skills.map((x) => x.id)).toEqual(GENESIS_SKILLS.map((x) => x.id));
    expect(g.skillPrice).toBe(SKILL_PRICE);
    expect(g.skillPriceByEra).toEqual(SKILL_PRICE_BY_ERA);
    expect(g.wisdomPayoutByEra).toEqual(WISDOM_PAYOUT_BY_ERA);
    expect(g.eraSpeeds[0]).toBe(1);
    for (const [kind, costs] of Object.entries(g.upgrades)) {
      expect(costs[0]).toBe(nextGenesisUpgrade(kind, {}).cost);
      expect(costs.length).toBeGreaterThan(1);
    }
  });

  it("refuses a lever it does not know", () => {
    expect(() => withOverrides(defaultRules(), { "auto.nope": 1 })).toThrow(/no lever/);
  });
});

describe("journey model", () => {
  it("plays the same game for the same seed", () => {
    const rules = defaultRules();
    const a = simulate(rules, PROFILE_BY_ID.regular, deps, { seed: 3, maxHours: 1 });
    const b = simulate(rules, PROFILE_BY_ID.regular, deps, { seed: 3, maxHours: 1 });
    expect(a.final).toEqual(b.final);
    expect(a.events.length).toBe(b.events.length);
  });

  it("gets every profile through the early game", () => {
    const { runsByProfile } = runJourney({ players: 2, hours: 2, snapshotEvery: 60 });
    for (const runs of Object.values(runsByProfile)) {
      for (const run of runs) {
        expect(run.final.autos).toBeGreaterThan(5);
        expect(run.final.rooms).toBeGreaterThan(1);
      }
    }
  });

  it("earns Reasoning by pressing Think", () => {
    const run = (overrides) =>
      simulate(withOverrides(defaultRules(), overrides), PROFILE_BY_ID.regular, deps, { seed: 2, maxHours: 2 });
    const clicking = run({});
    expect(clicking.final.reasoningClicked).toBeGreaterThan(0);
    expect(run({ "reasoning.clicksPerSecond": 0 }).final.reasoningClicked).toBe(0);
  });

  it("speeds production by the Epiphanies' boost", () => {
    const on = {};
    const flat = { "epiphany.yield": 1, "epiphany.reasoning": 1 };
    const run = (overrides) =>
      simulate(withOverrides(defaultRules(), overrides), PROFILE_BY_ID.hardcore, deps, { seed: 1, maxHours: 2 });
    expect(run(on).final.cards).toBeGreaterThan(run(flat).final.cards);
  });

  it("earns Wisdom only from civilizations and spends it on Geneses upgrades and Epiphanies", () => {
    const run = simulate(defaultRules(), PROFILE_BY_ID.hardcore, deps, { seed: 1, maxHours: 6 });
    expect(prices(defaultRules()).card(0).wisdom).toBe(0);
    expect(run.final.civs).toBeGreaterThan(0);
    // Every civilization pays its years, more at each level reached.
    const years = run.final.civYears.reduce((a, b) => a + b, 0);
    expect(run.final.genesisWisdom).toBeGreaterThan(years);
    expect(run.final.genesisWisdom).toBeLessThanOrEqual(years * 10);
    expect(run.final.genesisUpgrades.training).toBeGreaterThan(0);
    expect(run.final.genesisUpgrades.settlers).toBeGreaterThan(0);
    expect(run.final.epiphanies).toBeGreaterThan(0);
  });

  it("answers catastrophes, which only strike when they are on", () => {
    const met = (overrides) => {
      const { catastrophes } = simulate(withOverrides(defaultRules(), overrides), PROFILE_BY_ID.casual, deps, { seed: 1, maxHours: 4 }).final;
      return catastrophes.population + catastrophes.skills + catastrophes.miracles;
    };
    expect(met({ "geneses.catastropheRate": 0 })).toBe(0);
    expect(met({})).toBeGreaterThan(0);
  });

  it("still plays the game as it was before Geneses", () => {
    const run = simulate(preGenesesRules(), PROFILE_BY_ID.hardcore, deps, { seed: 1, maxHours: 4 });
    expect(run.final.civs).toBe(0);
    expect(run.final.cards).toBe(WISDOM_CARDS.length);
    expect(run.final.epiphanies).toBe(10);
    expect(run.final.genesisWisdom).toBe(0);
  });
});
