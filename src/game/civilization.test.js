import { describe, expect, it } from "vitest";
import {
  ERAS,
  ERA_SECONDS,
  EVENT_CHANCE,
  MIRACLE_OPTION,
  START_POPULATION,
  HARVESTS,
  ZERO_SKILL_LUCK,
  harvestChange,
  luck,
  zeroSkills,
  WIN_YEARS,
  advanceYear,
  affordableSkills,
  assignedSkills,
  cardEra,
  catastropheChance,
  catastropheOptions,
  describeGift,
  eraLength,
  eventIndexForYear,
  eventYear,
  eventYears,
  forceCatastrophe,
  populationScale,
  reconstructionEffect,
  resolveEvent,
  rollGifts,
  rollHarvest,
  scaled,
  scheduleEvents,
  skillsCost,
  skillPrice,
  SKILL_PRICE,
  bestEra,
  genesisWisdom,
  wisdomPayout,
  startCivilization,
  yearsPerAdvance,
  yearsPerSecond,
} from "./civilization.js";
import { WISDOM_CARDS } from "../wisdomCards.js";

// A random() that returns `values` in turn, over and over.
const rolls = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

const skills = { heritage: 2, navigation: 1, diplomacy: 0, science: 3 };

// A civilization waiting on `pendingEvent`, otherwise as started.
const waiting = (pendingEvent, extra = {}) => ({
  ...startCivilization(skills),
  pendingEvent,
  ...extra,
});

describe("civilization setup", () => {
  it("costs one currency a skill and starts with those skills to spend", () => {
    expect(skillsCost(skills)).toEqual({ culture: 2, geography: 1, stem: 3 });
    expect(assignedSkills(skills)).toBe(6);
    expect(startCivilization(skills)).toMatchObject({
      year: 0,
      era: 0,
      population: START_POPULATION,
      skills,
      miracles: 0,
    });
  });

  it("keeps the skills the player can still afford, lowering the rest", () => {
    const currencies = { culture: 5, geography: 0.5, history: 9, stem: 2 };
    expect(affordableSkills(skills, currencies)).toEqual({
      heritage: 2,
      navigation: 0,
      diplomacy: 0,
      science: 2,
    });
    expect(affordableSkills(skills, { culture: 9, geography: 9, stem: 9 }, 4))
      .toEqual({ heritage: 2, navigation: 1, diplomacy: 0, science: 1 });
  });

  it("prices skills and pays Wisdom by the player's level, the best era", () => {
    expect(bestEra(0)).toBe(0);
    expect(bestEra(ERAS[2].start)).toBe(2);
    expect(bestEra(WIN_YEARS)).toBe(ERAS.length - 1);
    expect(skillPrice(0)).toBe(SKILL_PRICE);
    expect(skillPrice(2)).toBe(2 * SKILL_PRICE);
    expect(wisdomPayout(0)).toBe(1);
    expect(wisdomPayout(2)).toBe(3);
    expect(genesisWisdom(30)).toBe(30);
    expect(genesisWisdom(30, 2)).toBe(90);
    for (let era = 1; era < ERAS.length; era += 1) {
      expect(skillPrice(era)).toBeGreaterThanOrEqual(skillPrice(era - 1));
      expect(wisdomPayout(era)).toBeGreaterThan(wisdomPayout(era - 1));
    }
    expect(skillPrice(99)).toBe(skillPrice(ERAS.length - 1));
  });

  it("costs and fits skills at the price given", () => {
    expect(skillsCost(skills, 20)).toEqual({ culture: 40, geography: 20, stem: 60 });
    expect(
      affordableSkills(skills, { culture: 30, geography: 19, stem: 100 }, Infinity, 20),
    ).toEqual({ heritage: 1, navigation: 0, diplomacy: 0, science: 3 });
  });
});

describe("eras", () => {
  it("runs ten eras, Modern third from last, ending in the Interstellar Era", () => {
    expect(ERAS).toHaveLength(10);
    expect(ERAS[0].name).toBe("Prehistory");
    expect(ERAS.at(-3).name).toBe("Modern Era");
    expect(ERAS.at(-2).name).toBe("Transhumanist Age");
    expect(ERAS.at(-1).name).toBe("Interstellar Era");
    expect(ERAS.reduce((sum, _, era) => sum + eraLength(era), 0)).toBe(WIN_YEARS);
  });

  it("scales numbers by era to two significant figures", () => {
    expect(scaled(3, 0)).toBe(3);
    expect(scaled(6, 1)).toBe(8);
    expect(scaled(3, 9)).toBe(45);
    expect(populationScale(0)).toBe(10);
    expect(populationScale(ERAS[1].start)).toBeCloseTo(120);
    expect(populationScale(10)).toBeCloseTo(10 * Math.sqrt(12));
  });

  it("offers three different Gifts on reaching an era", () => {
    let civ = { ...startCivilization(skills), year: ERAS[1].start - 1 };
    civ = advanceYear(civ, { random: rolls(0.9) });
    expect(civ.era).toBe(1);
    expect(civ.pendingEvent.kind).toBe("gift");
    expect(new Set(civ.pendingEvent.choices).size).toBe(3);
    // Waiting on the player: it does not move.
    expect(advanceYear(civ, { random: rolls(0) })).toBe(civ);
    // An answer not offered changes nothing.
    expect(resolveEvent(civ, "nonsense")).toBe(civ);
  });

  it("stops offering a Gift taken as often as it can be", () => {
    const civ = { ...startCivilization(skills), perks: { war: 3, harvest: 3 } };
    for (let i = 0; i < 30; i++) {
      const choices = rollGifts(civ, Math.random);
      expect(choices).not.toContain("war");
      expect(choices).not.toContain("harvest");
    }
  });

  it("applies Gifts, the same in every era", () => {
    const civ = { ...startCivilization(skills), era: 1 };
    const gift = (id) => resolveEvent({ ...civ, pendingEvent: { kind: "gift", era: 1, choices: [id] } }, id);
    expect(gift("science").skills.science).toBe(3 + 8);
    expect(gift("allSkills").skills).toEqual({ heritage: 5, navigation: 4, diplomacy: 3, science: 6 });
    expect(gift("miracle").miracles).toBe(1);
    expect(gift("boom").population).toBe(15);
    expect(gift("war").perks.war).toBe(1);
    expect(describeGift(civ, "science").desc).toBe("+8 Science");
    expect(describeGift({ ...civ, perks: { war: 1 } }, "war").desc).toBe(
      "50% less losses from War",
    );
    expect(describeGift(civ, "harvest")).toEqual({ title: "Bountiful Harvests", desc: "+25% Luck" });
  });
});

describe("harvests", () => {
  const full = { ...startCivilization(skills), skills: { ...skills, diplomacy: 1 } };

  it("rolls good and poor evenly at 100% Luck, just enough 15%", () => {
    expect(luck(full)).toBe(1);
    expect(rollHarvest(() => 0.42, full).kind).toBe("g");
    expect(rollHarvest(() => 0.43, full).kind).toBe("p");
    expect(rollHarvest(() => 0.86, full).kind).toBe("j");
  });

  it("loses Luck for each skill at 0 and gains it with Bountiful Harvests", () => {
    const civ = startCivilization(skills); // diplomacy at 0
    expect(zeroSkills(civ)).toBe(1);
    expect(luck(civ)).toBe(1 - ZERO_SKILL_LUCK);
    expect(luck({ ...full, perks: { harvest: 2 } })).toBe(1.5);
    expect(luck({ ...civ, skills: {} })).toBe(0);
    // At 0% every harvest that isn't just enough is poor.
    expect(rollHarvest(() => 0, { ...civ, skills: {} }).kind).toBe("p");
    // At 75%, good takes 85% × 3/8 of the rolls.
    expect(rollHarvest(() => 0.318, civ).kind).toBe("g");
    expect(rollHarvest(() => 0.32, civ).kind).toBe("p");
  });

  it("moves at least a whole person", () => {
    const [good, poor, enough] = ["g", "p", "j"].map((kind) => HARVESTS.find((h) => h.kind === kind));
    expect(harvestChange(full, good)).toBe(1);
    expect(harvestChange(full, enough)).toBe(0);
    expect(harvestChange(full, poor)).toBe(-1);
    const big = { ...full, population: 1e6 };
    expect(harvestChange(big, good)).toBeCloseTo(1e6 * good.change);
    expect(harvestChange(big, poor)).toBeCloseTo(1e6 * poor.change);
  });

  it("nudges the Population and keeps the history", () => {
    let civ = startCivilization(skills);
    const quiet = { random: rolls(0, 0.99), eventChance: 0, catastropheRate: 0 };
    civ = advanceYear(civ, quiet);
    expect(civ).toMatchObject({ year: 1, harvests: "g" });
    expect(civ.population).toBe(11);
  });
});

describe("Reconstruction events", () => {
  it("gives each era three Reconstructions, spread through it", () => {
    const years = eventYears(30);
    expect(years).toHaveLength(30);
    for (let i = 0; i < 30; i++) {
      const era = cardEra(i, 30);
      expect(era).toBe(Math.floor(i / 3));
      expect(years[i]).toBeGreaterThan(ERAS[era].start);
      expect(years[i]).toBeLessThan(ERAS[era + 1]?.start ?? WIN_YEARS + 1);
      expect(eventIndexForYear(eventYear(i, 30), 30)).toBe(i);
    }
  });

  it("schedules two of an era's three at random", () => {
    const { indexes } = scheduleEvents(3, EVENT_CHANCE, 30, rolls(0.5));
    expect(indexes).toHaveLength(2);
    for (const index of indexes) expect(cardEra(index, 30)).toBe(3);
    expect(scheduleEvents(3, 1, 30, rolls(0.5)).indexes).toEqual([9, 10, 11]);
    expect(scheduleEvents(3, 0, 30, rolls(0.5)).indexes).toEqual([]);
  });

  it("holds a scheduled event on its year until answered", () => {
    const year = eventYear(0, 50);
    let civ = { ...startCivilization(skills), year: year - 1 };
    civ = advanceYear(civ, { count: 50, eventChance: 1, random: rolls(0.9) });
    expect(civ.pendingEvent).toEqual({ kind: "reconstruction", index: 0 });
    expect(advanceYear(civ, { count: 50 })).toBe(civ);
    const unscheduled = advanceYear(
      { ...startCivilization(skills), year: year - 1 },
      { count: 50, eventChance: 0, catastropheRate: 0, random: rolls(0.9) },
    );
    expect(unscheduled.pendingEvent).toBe(null);
  });

  it("doubles the Population when owned, adding no skills, and kills people when not", () => {
    const fire = WISDOM_CARDS.findIndex((card) => card.id === "wisdom-fire");
    const civ = waiting({ kind: "reconstruction", index: fire });
    expect(reconstructionEffect({ ...civ, population: 20 })).toEqual({ growth: 2, loss: 15 });
    // The calculated loss, even past the Population.
    expect(reconstructionEffect(civ).loss).toBe(15);
    expect(resolveEvent(civ, true)).toMatchObject({
      population: 20,
      skills,
      pendingEvent: null,
    });
    expect(
      resolveEvent({ ...civ, population: 20 }, false),
    ).toMatchObject({ population: 5, ended: false });
    expect(resolveEvent(civ, false)).toMatchObject({ population: 0, ended: true, won: false });
  });

  it("grows more with a Golden Age and loses less with Preservation", () => {
    const civ = waiting(
      { kind: "reconstruction", index: 0 },
      { population: 100, perks: { goldenAge: 1, preservation: 1 } },
    );
    const effect = reconstructionEffect(civ);
    expect(effect.growth).toBe(2.25);
    expect(effect.loss).toBe(12);
  });

  it("ends a civilization that misses a Reconstruction in the last era, however far ahead", () => {
    const last = ERAS.length - 1;
    const year = ERAS[last].start + 1;
    const ahead = populationScale(year) * 1000;
    const civ = {
      ...startCivilization(skills),
      year,
      era: last,
      population: ahead,
      perks: { preservation: 2 },
      pendingEvent: { kind: "reconstruction", index: WISDOM_CARDS.length - 1 },
    };
    expect(reconstructionEffect(civ).loss).toBeGreaterThanOrEqual(Math.floor(ahead));
    expect(resolveEvent(civ, false)).toMatchObject({ ended: true, won: false });
    // The era before only takes its scaled loss.
    const before = { ...civ, era: last - 1, year: ERAS[last].start - 1 };
    expect(resolveEvent(before, false)).toMatchObject({ ended: false });
  });
});

describe("catastrophes", () => {
  it("strike about twice an era", () => {
    for (let era = 0; era < ERAS.length; era++) {
      expect(catastropheChance(era) * eraLength(era)).toBeCloseTo(2);
    }
    const civ = advanceYear(
      { ...startCivilization(skills), year: 3 },
      { eventChance: 0, random: rolls(0.9, 0, 0, 0) },
    );
    expect(civ.pendingEvent.kind).toBe("catastrophe");
  });

  it("strike at least once an era, near its end if none has", () => {
    const end = ERAS[1].start;
    const calm = { eventChance: 0, random: rolls(0.9) };
    const early = advanceYear({ ...startCivilization(skills), year: end - 4 }, calm);
    expect(early.pendingEvent).toBe(null);
    const late = advanceYear({ ...startCivilization(skills), year: end - 3 }, calm);
    expect(late.pendingEvent.kind).toBe("catastrophe");
    expect(late.catastropheEra).toBe(0);
    // Not once the era has had one, nor with catastrophes off.
    const had = advanceYear({ ...startCivilization(skills), year: end - 2, catastropheEra: 0 }, calm);
    expect(had.pendingEvent).toBe(null);
    const off = advanceYear({ ...startCivilization(skills), year: end - 2 }, { ...calm, catastropheRate: 0 });
    expect(off.pendingEvent).toBe(null);
  });

  it("offers War's choices: Diplomacy, Population or a Miracle", () => {
    const civ = waiting({ kind: "catastrophe", id: "war" }, { skills: { ...skills, diplomacy: 3 } });
    const options = catastropheOptions(civ, "war");
    expect(options.map((o) => o.id)).toEqual(["diplomacy", "population", MIRACLE_OPTION]);
    expect(options[0]).toMatchObject({ label: "Keep the Peace", amount: 3, affordable: true });
    expect(options[1]).toMatchObject({ label: "Go to War", population: 3, affordable: true });
    expect(options[2].affordable).toBe(false);
    expect(resolveEvent(civ, "diplomacy")).toMatchObject({ skills: { diplomacy: 0 }, pendingEvent: null });
    expect(resolveEvent(civ, "population").population).toBe(7);
    // Without a Miracle, that answer changes nothing.
    expect(resolveEvent(civ, MIRACLE_OPTION)).toBe(civ);
    expect(resolveEvent({ ...civ, miracles: 2 }, MIRACLE_OPTION)).toMatchObject({
      miracles: 1,
      population: 10,
      pendingEvent: null,
    });
  });

  it("shows the full calculated loss, even past the Population", () => {
    const civ = waiting({ kind: "catastrophe", id: "plague" }, { population: 2.6 });
    const option = catastropheOptions(civ, "plague").find((o) => o.id === "population");
    expect(option.population).toBeGreaterThan(2);
    expect(resolveEvent(civ, "population")).toMatchObject({ population: 0, ended: true, won: false });
  });

  it("refuses a skill the civilization cannot pay", () => {
    const civ = waiting({ kind: "catastrophe", id: "plague" }, { skills: { ...skills, science: 2 } });
    expect(catastropheOptions(civ, "plague").find((o) => o.id === "science").affordable).toBe(false);
    expect(resolveEvent(civ, "science")).toBe(civ);
  });

  it("pays each catastrophe in one skill of its own", () => {
    const skillOf = (id) =>
      catastropheOptions(startCivilization(skills), id).filter((o) => o.skill).map((o) => o.skill);
    expect(["war", "plague", "famine", "disaster"].map(skillOf)).toEqual([
      ["diplomacy"],
      ["science"],
      ["heritage"],
      ["navigation"],
    ]);
    const disaster = catastropheOptions(startCivilization(skills), "disaster");
    expect(disaster.find((o) => o.skill).label).toBe("Rebuild");
  });

  it("cuts every cost with protection", () => {
    const civ = waiting({ kind: "catastrophe", id: "famine" }, { perks: { famine: 2 } });
    const options = catastropheOptions(civ, "famine");
    expect(options.map((o) => o.id)).toEqual(["population", "heritage", MIRACLE_OPTION]);
    expect(options[0].population).toBe(Math.round(10 * 0.35 * 0.5));
    expect(options[1].amount).toBe(2);
  });

  it("can be forced by Debug", () => {
    const civ = startCivilization(skills);
    expect(forceCatastrophe(civ, "plague", () => 0.7).pendingEvent).toEqual({
      kind: "catastrophe",
      id: "plague",
      roll: 0.7,
    });
    const busy = { ...civ, pendingEvent: { kind: "catastrophe", id: "war" } };
    expect(forceCatastrophe(busy, "plague")).toBe(busy);
  });

  it("ends the civilization when the people run out", () => {
    const civ = waiting({ kind: "catastrophe", id: "plague" }, { population: 1 });
    expect(resolveEvent(civ, "population")).toMatchObject({ population: 0, ended: true, won: false });
  });
});

describe("winning", () => {
  it("wins on reaching the goal, once nothing waits", () => {
    const quiet = { eventChance: 0, catastropheRate: 0, random: rolls(0.9) };
    const civ = advanceYear({ ...startCivilization(skills), era: 9, year: WIN_YEARS - 1 }, quiet);
    expect(civ).toMatchObject({ year: WIN_YEARS, ended: true, won: true });
  });
});

describe("time", () => {
  it("starts Prehistory at 1 year a second, taking twice as long", () => {
    expect(yearsPerSecond(0)).toBe(1);
    expect(eraLength(0) / yearsPerSecond(0)).toBeCloseTo(2 * ERA_SECONDS);
  });

  it("runs faster in each longer era, so every later era takes ERA_SECONDS", () => {
    for (let era = 0; era < ERAS.length; era++) {
      if (era > 0) expect(eraLength(era) / yearsPerSecond(era)).toBeCloseTo(ERA_SECONDS);
      if (era > 0) expect(yearsPerSecond(era)).toBeGreaterThan(yearsPerSecond(era - 1));
    }
  });

  it("advances a year a press in Prehistory, and each era in about as many presses", () => {
    expect(yearsPerAdvance(0)).toBe(1);
    for (let era = 0; era < ERAS.length; era++) {
      const presses = eraLength(era) / yearsPerAdvance(era);
      expect(presses).toBeGreaterThanOrEqual(15);
      expect(presses).toBeLessThan(25);
    }
  });
});
