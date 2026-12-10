import { describe, expect, it } from "vitest";
import { defaultRules, withOverrides } from "./rules.js";
import { prices, simulate } from "./engine.js";
import { PROFILE_BY_ID } from "./profiles.js";
import { deps, runJourney } from "./journey.js";
import { WISDOM_CARDS } from "../../src/wisdomCards.js";

describe("journey rules", () => {
  it("prices every Wisdom card as the game does", () => {
    const price = prices(defaultRules());
    WISDOM_CARDS.forEach((card, i) => {
      expect(price.card(i).effort).toBe(card.effort);
      expect(price.card(i).cost).toEqual(card.cost);
    });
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

  it("speeds production by the Vital Article boost", () => {
    const flat = { "vital.boost": 0 };
    const boosted = { "vital.boost": 0.5 };
    const run = (overrides) =>
      simulate(withOverrides(defaultRules(), overrides), PROFILE_BY_ID.hardcore, deps, { seed: 1, maxHours: 3 });
    expect(run(boosted).final.cards).toBeGreaterThanOrEqual(run(flat).final.cards);
  });
});
