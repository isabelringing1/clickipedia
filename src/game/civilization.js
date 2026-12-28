// Civilizations on the Geneses tab: a roguelike run through ERAS of human
// history, won by lasting WIN_YEARS. The player hands out skills, each paid
// for with one of its category's currency; those skills are the run's
// resources. Then the civilization plays out by itself, a year at a time,
// faster in each longer era so that every era takes about ERA_SECONDS (see
// yearsPerSecond).
//
// The run tracks its Population (it ends once that falls below 1), its
// skills, its Miracles and the Gifts it has taken (perks). Each year:
//   - A harvest nudges the Population a little (see HARVESTS); a poor one
//     takes at least POOR_HARVEST_MIN_LOSS. Luck sets how often harvests
//     are good or poor, and each skill at 0 lowers it (see luck).
//   - Reaching a new era offers three Gifts to pick one from (see GIFTS).
//   - A Reconstruction's year (see eventYears) may bring its event: three
//     per era, two of them (EVENT_CHANCE) picked at random each era.
//     Owning it doubles the Population (RECONSTRUCTION_GROWTH); not owning
//     it kills RECONSTRUCTION_LOSS of populationScale.
//   - Otherwise a Catastrophe may strike (CATASTROPHES_PER_ERA on average):
//     pay in Population or in skills, or spend a Miracle.
// Skill amounts scale by era (eraScale); losses of people by the era's
// expected Population (populationScale), so the growth feels exponential
// and the losses stay as devastating. Reconstructions are the gate: a run
// without them falls behind the curve and soon dies.

import { WISDOM_CARDS } from "../wisdomCards.js";

// Each skill is paid for in one currency.
export const GENESIS_SKILLS = [
  { id: "heritage", name: "Heritage", currency: "culture" },
  { id: "navigation", name: "Navigation", currency: "geography" },
  { id: "diplomacy", name: "Diplomacy", currency: "history" },
  { id: "science", name: "Science", currency: "stem" },
];

const SKILL_BY_ID = Object.fromEntries(GENESIS_SKILLS.map((s) => [s.id, s]));

// Skill ids older saves used, by today's.
export const LEGACY_SKILL_IDS = {
  collaboration: "heritage",
  vitality: "heritage",
  oralTradition: "diplomacy",
};

// What the skills not given to any category are called.
export const UNASSIGNED_SKILLS_NAME = "Skills";

// The player's level is the furthest era any civilization has reached (the
// era of the longest one: see bestEra). Each level raises what a skill
// costs of its currency, SKILL_PRICE × SKILL_PRICE_BY_ERA, and what a
// civilization earns, WISDOM_PER_YEAR × WISDOM_PAYOUT_BY_ERA for each year
// it lasts: a civilization worth more costs more to found.
export const SKILL_PRICE = 1;
export const SKILL_PRICE_BY_ERA = [1, 1.5, 2, 3, 4, 6, 8, 11, 15, 20];
export const WISDOM_PAYOUT_BY_ERA = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function byEra(table, era) {
  return table[Math.min(Math.max(0, era), table.length - 1)];
}

// What a skill costs at level `era`.
export function skillPrice(era = 0) {
  return SKILL_PRICE * byEra(SKILL_PRICE_BY_ERA, era);
}

// How many times WISDOM_PER_YEAR a civilization earns at level `era`.
export function wisdomPayout(era = 0) {
  return byEra(WISDOM_PAYOUT_BY_ERA, era);
}

// `raw` kept to two significant figures (at least 1).
function twoFigures(raw) {
  if (raw < 10) return Math.max(1, Math.round(raw));
  const unit = 10 ** (Math.floor(Math.log10(raw)) - 1);
  return Math.round(raw / unit) * unit;
}

// What a civilization is called unless the player names it, and the
// longest name the player can give one.
export const defaultCivilizationName = (number) => `Civilization ${number}`;
export const CIVILIZATION_NAME_LENGTH = 40;

// A civilization that lasts this long wins the game.
export const WIN_YEARS = 4000;

// The eras of a run, by the year each starts (bare: named without "the",
// see eraPhrase). Short at first, longer later;
// time runs faster in the longer ones (see yearsPerSecond).
export const ERAS = [
  { id: "prehistory", name: "Prehistory", start: 0, bare: true },
  { id: "stone", name: "Stone Age", start: 20 },
  { id: "bronze", name: "Bronze Age", start: 50 },
  { id: "classical", name: "Antiquity", start: 100, bare: true },
  { id: "medieval", name: "Middle Ages", start: 180 },
  { id: "renaissance", name: "Renaissance", start: 300 },
  { id: "industrial", name: "Industrial Age", start: 500 },
  { id: "modern", name: "Modern Era", start: 850 },
  { id: "transhumanist", name: "Transhumanist Age", start: 1500 },
  { id: "interstellar", name: "Interstellar Era", start: 2600 },
];

// An era as a sentence names it: "the Stone Age", but "Antiquity" (the
// eras marked bare take no "the").
export function eraPhrase(era) {
  return era.bare ? era.name : `the ${era.name}`;
}

export function eraLength(era) {
  return (ERAS[era + 1]?.start ?? WIN_YEARS) - ERAS[era].start;
}

// Seconds each era takes to play out (not counting events, which wait on
// the player). Prehistory, the first era the player sees, takes twice as
// long: its 20 years at 1 year a second.
export const ERA_SECONDS = 10;
export const FIRST_ERA_SECONDS = 2 * ERA_SECONDS;

export function eraSeconds(era) {
  return era === 0 ? FIRST_ERA_SECONDS : ERA_SECONDS;
}

// How many years a second pass in `era`: its length over its seconds.
export function yearsPerSecond(era) {
  const clamped = Math.min(Math.max(0, era), ERAS.length - 1);
  return eraLength(clamped) / eraSeconds(clamped);
}

// Presses of A each era takes, about: a press plays out yearsPerAdvance
// years, the era's share of them, so a long late era goes by in as many
// presses as Prehistory (a year a press).
export const ADVANCES_PER_ERA = eraLength(0);

export function yearsPerAdvance(era) {
  const clamped = Math.min(Math.max(0, era), ERAS.length - 1);
  return Math.max(1, Math.round(eraLength(clamped) / ADVANCES_PER_ERA));
}

// How much bigger each era's skill numbers (catastrophes' skill costs, skill
// Gifts) are than the last's. Nothing refills skills by itself
// (Reconstructions add none), so the skills a civilization starts with,
// as many as its Population, have to last the run: a few hundred cover
// the late eras' catastrophes, a few dozen run out in the middle ones.
export const ERA_SCALE_GROWTH = 1.35;

export function eraScale(era) {
  return ERA_SCALE_GROWTH ** era;
}

// `base` scaled to `era`, kept to two significant figures (at least 1).
export function scaled(base, era) {
  return twoFigures(base * eraScale(era));
}

// The Population a civilization starts with.
export const START_POPULATION = 10;

// What losses are measured against: the Population a civilization "should"
// have by `year`, POPULATION_SCALE_START (START_POPULATION: no head start)
// growing ×POPULATION_SCALE_GROWTH an era, smoothly through each era. That
// outgrows owned Reconstructions (×2, twice an era), so a civilization
// lives on its lead and on its skills (as many as its Population, see
// genesisUpgrades.js), which pay for catastrophes instead of people. Two
// walls, played in turn: a run dies in the first era whose Reconstructions
// it lacks, or where its skills run out. Monte Carlo of a sensible player
// (tools/journey/genesisPolicy.js), median years with every Reconstruction:
// 10 people about 25, 50 about 210, 100 about 610, 200 about 2,500 (wins
// 27%), 250 wins 52%, 300 71%, 400 91%. Owning only 11 caps a run near 170
// years, 20 near 790, 26 near 2,400.
export const POPULATION_SCALE_START = 10;
export const POPULATION_SCALE_GROWTH = 12;

// The era `year` falls in.
export function eraAt(year) {
  let era = 0;
  while (era + 1 < ERAS.length && ERAS[era + 1].start <= year) era++;
  return era;
}

// The player's level: the era of their longest civilization, `record`
// years (0 before any).
export function bestEra(record = 0) {
  return eraAt(record);
}

export function populationScale(year) {
  const era = eraAt(year);
  const progress = era + Math.min(1, (year - ERAS[era].start) / eraLength(era));
  return POPULATION_SCALE_START * POPULATION_SCALE_GROWTH ** progress;
}

// Each year's harvest: its letter (as the history keeps it) and how much of
// the Population it adds or takes (at least a person either way, see
// harvestChange). A "just enough" one comes JUST_ENOUGH_CHANCE of the time;
// Luck (see luck) shares out the rest between good and poor.
export const HARVESTS = [
  { kind: "g", change: 0.005 },
  { kind: "p", change: -0.0025 },
  { kind: "j", change: 0 },
];
export const JUST_ENOUGH_CHANCE = 0.15;
// A poor harvest takes at least this many people; a good one adds at least
// GOOD_HARVEST_MIN_GAIN.
export const POOR_HARVEST_MIN_LOSS = 1;
export const GOOD_HARVEST_MIN_GAIN = 1;

// Luck: how a civilization's harvests lean. At 100% a good harvest is as
// likely as a poor one; at 0% every harvest that isn't just enough is
// poor, at MAX_LUCK every one is good. Each Bountiful Harvests Gift adds
// HARVEST_GIFT_LUCK; each skill at 0 takes ZERO_SKILL_LUCK.
export const BASE_LUCK = 1;
export const MAX_LUCK = 2;
export const HARVEST_GIFT_LUCK = 0.25;
export const ZERO_SKILL_LUCK = 0.25;

// How many of the civilization's skills are at 0.
export function zeroSkills(civ) {
  return GENESIS_SKILLS.filter(({ id }) => !(civ.skills?.[id] > 0)).length;
}

// The civilization's Luck (1 is 100%).
export function luck(civ) {
  const raw =
    BASE_LUCK +
    (civ.perks?.harvest ?? 0) * HARVEST_GIFT_LUCK -
    zeroSkills(civ) * ZERO_SKILL_LUCK;
  return Math.min(MAX_LUCK, Math.max(0, raw));
}

// The people `harvest` adds (or, negative, takes) from the civilization.
export function harvestChange(civ, harvest) {
  const change = civ.population * harvest.change;
  if (harvest.change > 0) return Math.max(GOOD_HARVEST_MIN_GAIN, change);
  if (harvest.change === 0) return 0;
  return -Math.max(POOR_HARVEST_MIN_LOSS, -change);
}

// The share of an era's Reconstructions whose events happen (see
// scheduleEvents).
export const EVENT_CHANCE = 2 / 3;
// An owned Reconstruction multiplies the Population by this (plus
// GOLDEN_AGE_GROWTH for each Golden Age), and adds no skills: a skill left
// at 0 stays there until a Gift fills it (see luck). One not owned takes
// RECONSTRUCTION_LOSS of populationScale (less PRESERVATION_SAVE for each
// Preservation).
export const RECONSTRUCTION_GROWTH = 2;
export const GOLDEN_AGE_GROWTH = 0.25;
export const RECONSTRUCTION_LOSS = 1.5;
export const PRESERVATION_SAVE = 0.3;
// In the last era a missed Reconstruction also takes this share of the
// Population (less what Preservation saves, in the same proportion as
// above): more than all of it even with every Preservation, so the win needs
// the last era's Reconstructions. By then owned ones have put a
// civilization far ahead of populationScale (a median ×23), which a loss
// measured against the scale alone can't touch.
export const LAST_ERA_LOSS_SHARE = 2;

// Catastrophes an era on average.
export const CATASTROPHES_PER_ERA = 2;
// Every era has at least this many: one that has had none strikes in its
// last CATASTROPHE_DEADLINE_YEARS (a year with a Reconstruction's event is
// skipped, so it has a second chance).
export const MIN_CATASTROPHES_PER_ERA = 1;
export const CATASTROPHE_DEADLINE_YEARS = 2;
// What a skill option costs, before scaling.
export const CATASTROPHE_SKILL_COST = 3;
// Each tier of a catastrophe's protection gift cuts its costs this much.
export const PROTECTION_PER_TIER = 0.25;

// Each catastrophe: the share of populationScale it takes when paid in
// Population, and its options: each is paid in one skill of its own, so a
// skill at 0 leaves its catastrophe to be paid in people. Every
// catastrophe also offers a Miracle.
export const CATASTROPHES = [
  {
    id: "war",
    name: "War",
    loss: 0.3,
    options: [
      { id: "diplomacy", label: "Keep the Peace", skill: "diplomacy" },
      { id: "population", label: "Go to War" },
    ],
  },
  {
    id: "plague",
    name: "Plague",
    loss: 0.4,
    options: [
      { id: "population", label: "Succumb" },
      { id: "science", label: "Find a Cure", skill: "science" },
    ],
  },
  {
    id: "famine",
    name: "Famine",
    loss: 0.35,
    options: [
      { id: "population", label: "Starve" },
      { id: "heritage", label: "Ration Food", skill: "heritage" },
    ],
  },
  {
    id: "disaster",
    name: "Natural Disaster",
    loss: 0.35,
    options: [
      { id: "population", label: "Endure It" },
      { id: "navigation", label: "Rebuild", skill: "navigation" },
    ],
  },
];
export const CATASTROPHE_BY_ID = Object.fromEntries(
  CATASTROPHES.map((c) => [c.id, c]),
);
export const MIRACLE_OPTION = "miracle";

// The Gifts offered on reaching an era, GIFT_CHOICES at a time. One with a
// `max` can be taken that many times in a run. Amounts scale by era.
export const GIFT_CHOICES = 3;
export const GIFT_SKILLS = 6;
export const GIFT_ALL_SKILLS = 2;
export const BOOM_GROWTH = 0.5;
export const GIFTS = [
  ...GENESIS_SKILLS.map(({ id }) => ({ id, skill: id })),
  { id: "allSkills" },
  { id: "harvest", max: 3 },
  { id: "war", protects: "war", max: 3 },
  { id: "plague", protects: "plague", max: 3 },
  { id: "famine", protects: "famine", max: 3 },
  { id: "disaster", protects: "disaster", max: 3 },
  { id: "miracle" },
  { id: "boom" },
  { id: "goldenAge", max: 2 },
  { id: "preservation", max: 2 },
];
const GIFT_BY_ID = Object.fromEntries(GIFTS.map((g) => [g.id, g]));

// Wisdom a civilization earns: WISDOM_PER_YEAR for each year it lasts,
// times the payout of level `era` (see wisdomPayout), counting the era it
// reached itself.
export const WISDOM_PER_YEAR = 1;

export function genesisWisdom(years, era = 0) {
  return Math.max(0, years) * WISDOM_PER_YEAR * wisdomPayout(era);
}

export function emptySkills() {
  return Object.fromEntries(GENESIS_SKILLS.map(({ id }) => [id, 0]));
}

// How many skills `skills` (count per skill id) gives out.
export function assignedSkills(skills) {
  return GENESIS_SKILLS.reduce((sum, { id }) => sum + (skills?.[id] ?? 0), 0);
}

// What `skills` costs, by currency id, at `price` a skill.
export function skillsCost(skills, price = SKILL_PRICE) {
  const cost = {};
  for (const { id, currency } of GENESIS_SKILLS) {
    const count = skills?.[id] ?? 0;
    if (count > 0) {
      cost[currency] = Math.round(((cost[currency] ?? 0) + count * price) * 100) / 100;
    }
  }
  return cost;
}

// `skills` cut down to what the player can give out: each skill lowered
// until its currency in `currencies` pays for it (at `price` a skill), then,
// if more than `budget` are given out in all, the last skills lowered until
// they fit.
export function affordableSkills(
  skills,
  currencies = {},
  budget = Infinity,
  price = SKILL_PRICE,
) {
  const result = emptySkills();
  const left = {};
  let room = Math.max(0, budget);
  for (const { id, currency } of GENESIS_SKILLS) {
    const wanted = skills?.[id];
    if (!Number.isInteger(wanted) || wanted <= 0) continue;
    if (!(currency in left)) left[currency] = currencies[currency] ?? 0;
    const count = Math.max(
      0,
      Math.min(wanted, Math.floor(left[currency] / price), room),
    );
    result[id] = count;
    left[currency] -= count * price;
    room -= count;
  }
  return result;
}

// --- Reconstructions' events -----------------------------------------------

// The era of the Reconstruction at `index` of `count`: shared out evenly in
// order, so 30 give three an era.
export function cardEra(index, count = WISDOM_CARDS.length) {
  return Math.min(ERAS.length - 1, Math.floor((index * ERAS.length) / count));
}

// The event year of each of `count` Reconstructions, in order: each era's
// evenly spread through it, never on its first year.
const eventYearsCache = new Map();
export function eventYears(count = WISDOM_CARDS.length) {
  let years = eventYearsCache.get(count);
  if (years) return years;
  years = [];
  for (let era = 0; era < ERAS.length; era++) {
    const indexes = [];
    for (let i = 0; i < count; i++) if (cardEra(i, count) === era) indexes.push(i);
    const length = eraLength(era);
    indexes.forEach((index, k) => {
      const offset = Math.max(
        1,
        Math.floor(((k + 0.5) * length) / indexes.length),
      );
      years[index] = Math.max(ERAS[era].start + offset, (years[index - 1] ?? 0) + 1);
    });
  }
  eventYearsCache.set(count, years);
  return years;
}

export function eventYear(index, count = WISDOM_CARDS.length) {
  return eventYears(count)[index];
}

// The index of the Reconstruction whose event year is `year`, or -1.
export function eventIndexForYear(year, count = WISDOM_CARDS.length) {
  return eventYears(count).indexOf(year);
}

// --- A run -----------------------------------------------------------------

// Each harvest with its chance this year, by the civilization's Luck.
export function harvestChances(civ) {
  const share = (1 - JUST_ENOUGH_CHANCE) * (luck(civ) / MAX_LUCK);
  const chance = { g: share, p: 1 - JUST_ENOUGH_CHANCE - share, j: JUST_ENOUGH_CHANCE };
  return HARVESTS.map((harvest) => ({ ...harvest, chance: chance[harvest.kind] }));
}

export function rollHarvest(random = Math.random, civ = {}) {
  const harvests = harvestChances(civ);
  let roll = random();
  for (const harvest of harvests) {
    if (roll < harvest.chance) return harvest;
    roll -= harvest.chance;
  }
  return harvests[harvests.length - 1];
}

// A new civilization with `skills` given out and `population`, at year 0.
export function startCivilization(skills, population = START_POPULATION) {
  const resources = emptySkills();
  for (const { id } of GENESIS_SKILLS) resources[id] = skills?.[id] ?? 0;
  return {
    year: 0,
    era: 0,
    population,
    skills: resources,
    miracles: 0,
    // How many times each Gift with a `max` was taken.
    perks: {},
    harvests: "",
    // The Reconstructions whose events come this era (see scheduleEvents),
    // rolled on its first year.
    scheduled: null,
    // The era of the latest catastrophe (see MIN_CATASTROPHES_PER_ERA).
    catastropheEra: null,
    // What waits on the player, or null:
    //   { kind: "reconstruction", index }
    //   { kind: "catastrophe", id }
    //   { kind: "gift", era, choices: [gift ids] }
    pendingEvent: null,
    ended: false,
    won: false,
  };
}

function settle(civ) {
  if (civ.population < 1) return { ...civ, population: 0, ended: true, won: false };
  if (civ.year >= WIN_YEARS && civ.pendingEvent === null) {
    return { ...civ, ended: true, won: true };
  }
  return civ;
}

// Three different Gifts the civilization can still take, at random.
export function rollGifts(civ, random = Math.random) {
  const pool = GIFTS.filter(
    (gift) => !gift.max || (civ.perks[gift.id] ?? 0) < gift.max,
  );
  const choices = [];
  while (choices.length < GIFT_CHOICES && pool.length) {
    const [gift] = pool.splice(Math.floor(random() * pool.length), 1);
    choices.push(gift.id);
  }
  return choices;
}

function rollCatastrophe(random) {
  return CATASTROPHES[Math.floor(random() * CATASTROPHES.length)].id;
}

// The chance of a catastrophe each year of `era`: CATASTROPHES_PER_ERA
// spread over its years.
export function catastropheChance(era) {
  return Math.min(1, CATASTROPHES_PER_ERA / eraLength(era));
}

// Which of `era`'s Reconstructions have their event this run: `chance` of
// them (EVENT_CHANCE: two of three), rounded up or down at random, picked
// at random. A set number keeps an owner's growth steady; which ones, and
// when, still changes from run to run.
export function scheduleEvents(era, chance, count = WISDOM_CARDS.length, random = Math.random) {
  const pool = [];
  for (let i = 0; i < count; i++) if (cardEra(i, count) === era) pool.push(i);
  const wanted = chance * pool.length;
  let picks = Math.floor(wanted) + (random() < wanted - Math.floor(wanted) ? 1 : 0);
  const indexes = [];
  while (picks-- > 0 && pool.length) {
    indexes.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return { era, indexes: indexes.sort((a, b) => a - b) };
}

// The civilization a year on: its harvest, then a new era's Gifts, else a
// scheduled Reconstruction's event on its year (see scheduleEvents, with
// `eventChance`), else perhaps a catastrophe (with `catastropheChance` of
// the era, scaled by `catastropheRate`; and surely near the era's end if it
// has had none, see MIN_CATASTROPHES_PER_ERA). An event waits for
// resolveEvent.
// An ended civilization, or one waiting on an event, does not move.
export function advanceYear(
  civ,
  {
    count = WISDOM_CARDS.length,
    random = Math.random,
    eventChance = EVENT_CHANCE,
    catastropheRate = 1,
  } = {},
) {
  if (civ.ended || civ.pendingEvent !== null) return civ;
  const harvest = rollHarvest(random, civ);
  let next = {
    ...civ,
    year: civ.year + 1,
    population: civ.population + harvestChange(civ, harvest),
    harvests: civ.harvests + harvest.kind,
  };
  if (next.population < 1) return settle(next);
  const era = next.era + 1;
  if (era < ERAS.length && next.year >= ERAS[era].start) {
    next = { ...next, era };
    return { ...next, pendingEvent: { kind: "gift", era, choices: rollGifts(next, random) } };
  }
  if (next.scheduled?.era !== next.era) {
    next = { ...next, scheduled: scheduleEvents(next.era, eventChance, count, random) };
  }
  const index = eventIndexForYear(next.year, count);
  if (index >= 0 && next.scheduled.indexes.includes(index)) {
    return { ...next, pendingEvent: { kind: "reconstruction", index } };
  }
  if (next.year < WIN_YEARS && catastropheRate > 0) {
    const eraEnd = ERAS[next.era + 1]?.start ?? WIN_YEARS;
    const overdue =
      MIN_CATASTROPHES_PER_ERA > 0 &&
      next.catastropheEra !== next.era &&
      next.year >= eraEnd - CATASTROPHE_DEADLINE_YEARS;
    if (overdue || random() < catastropheChance(next.era) * catastropheRate) {
      return withCatastrophe(next, rollCatastrophe(random), random);
    }
  }
  return settle(next);
}

// The civilization with catastrophe `id` waiting, noting its era has had
// one. Its `roll`, in [0, 1), picks which of the catastrophe's texts it
// shows when it has several (see catastropheEvent in genesisEvents.js); a
// save from before rolls has none, and shows the first.
function withCatastrophe(civ, id, random) {
  return {
    ...civ,
    catastropheEra: civ.era,
    pendingEvent: { kind: "catastrophe", id, roll: random() },
  };
}

// The civilization with a catastrophe (`id`, else a random one) waiting on
// the player now (for Debug), unless it has ended or already waits.
export function forceCatastrophe(civ, id = null, random = Math.random) {
  if (civ.ended || civ.pendingEvent !== null) return civ;
  return withCatastrophe(civ, id ?? rollCatastrophe(random), random);
}

// --- What an event offers -----------------------------------------------

// The share of a catastrophe's cost its protection gifts leave.
function protectionLeft(civ, id) {
  return Math.max(0, 1 - (civ.perks[id] ?? 0) * PROTECTION_PER_TIER);
}

// What a Reconstruction's event does: { growth, loss } — the Population
// multiplier on Yes, and the people lost on No (as calculated, even past
// the Population: resolving it never leaves fewer than none).
export function reconstructionEffect(civ) {
  // The share of a missed Reconstruction's loss Preservation leaves.
  const kept = Math.max(
    0,
    1 - ((civ.perks.preservation ?? 0) * PRESERVATION_SAVE) / RECONSTRUCTION_LOSS,
  );
  const lastEra = civ.era === ERAS.length - 1 ? LAST_ERA_LOSS_SHARE : 0;
  return {
    growth: RECONSTRUCTION_GROWTH + (civ.perks.goldenAge ?? 0) * GOLDEN_AGE_GROWTH,
    loss: Math.round(
      (populationScale(civ.year) * RECONSTRUCTION_LOSS + civ.population * lastEra) * kept,
    ),
  };
}

// A catastrophe's options as the civilization can pay them: each
// { id, label, population } (people lost, as calculated, even past the
// Population) or
// { id, label, skill, amount }, plus the Miracle; each with `affordable`.
// When a protection Gift has made one cheaper, `unprotected` is what it
// would have cost without it (people or skill, as the option pays).
export function catastropheOptions(civ, id) {
  const catastrophe = CATASTROPHE_BY_ID[id];
  const left = protectionLeft(civ, id);
  const skillCost = (share) =>
    Math.ceil(scaled(CATASTROPHE_SKILL_COST, civ.era) * share);
  const peopleLost = (share) =>
    Math.round(populationScale(civ.year) * catastrophe.loss * share);
  const options = catastrophe.options.map((option) => {
    if (option.skill) {
      const amount = skillCost(left);
      const unprotected = skillCost(1);
      return {
        ...option,
        amount,
        ...(unprotected > amount ? { unprotected } : {}),
        affordable: (civ.skills[option.skill] ?? 0) >= amount,
      };
    }
    const population = peopleLost(left);
    const unprotected = peopleLost(1);
    return {
      ...option,
      population,
      ...(unprotected > population ? { unprotected } : {}),
      affordable: true,
    };
  });
  options.push({
    id: MIRACLE_OPTION,
    label: "Use a Miracle",
    miracle: 1,
    affordable: civ.miracles > 0,
  });
  return options;
}

// What a Gift gives at the civilization's era: { title, desc }.
export function describeGift(civ, id) {
  const gift = GIFT_BY_ID[id];
  const era = civ.era;
  const taken = civ.perks[id] ?? 0;
  if (gift.skill) {
    return {
      title: SKILL_BY_ID[gift.skill].name,
      desc: `+${scaled(GIFT_SKILLS, era)} ${SKILL_BY_ID[gift.skill].name}`,
    };
  }
  switch (id) {
    case "allSkills":
      return { title: "Renaissance Spirit", desc: `+${scaled(GIFT_ALL_SKILLS, era)} to every skill` };
    case "harvest":
      return {
        title: "Bountiful Harvests",
        desc: `+${Math.round(HARVEST_GIFT_LUCK * 100)}% Luck`,
      };
    case "war":
    case "plague":
    case "famine":
    case "disaster": {
      const name = CATASTROPHE_BY_ID[id].name;
      const titles = {
        war: "Fortifications",
        plague: "Medicine",
        famine: "Granaries",
        disaster: "Shelters",
      };
      return {
        title: taken > 0 ? `${titles[id]} ${taken + 1}` : titles[id],
        desc: `${Math.round((taken + 1) * PROTECTION_PER_TIER * 100)}% less losses from ${name}`,
      };
    }
    case "miracle":
      return { title: "Miracle", desc: "+1 Miracle (escape one catastrophe)" };
    case "boom":
      return { title: "Baby Boom", desc: `+${Math.round(BOOM_GROWTH * 100)}% Population` };
    case "goldenAge":
      return {
        title: "Golden Age",
        desc: `Owned Reconstructions grow Population ×${RECONSTRUCTION_GROWTH + (taken + 1) * GOLDEN_AGE_GROWTH}`,
      };
    case "preservation":
      return {
        title: "Preservation",
        desc: `Missed Reconstructions cost ${Math.round(((taken + 1) * PRESERVATION_SAVE * 100) / RECONSTRUCTION_LOSS)}% fewer people`,
      };
    default:
      return { title: id, desc: "" };
  }
}

function addSkills(skills, added) {
  const next = { ...skills };
  for (const [id, amount] of Object.entries(added)) next[id] = (next[id] ?? 0) + amount;
  return next;
}

function applyGift(civ, id) {
  const gift = GIFT_BY_ID[id];
  if (!gift) return civ;
  const perks = gift.max ? { ...civ.perks, [id]: (civ.perks[id] ?? 0) + 1 } : civ.perks;
  const next = { ...civ, perks };
  if (gift.skill) {
    return { ...next, skills: addSkills(civ.skills, { [gift.skill]: scaled(GIFT_SKILLS, civ.era) }) };
  }
  if (id === "allSkills") {
    const amount = scaled(GIFT_ALL_SKILLS, civ.era);
    return {
      ...next,
      skills: addSkills(civ.skills, Object.fromEntries(GENESIS_SKILLS.map((s) => [s.id, amount]))),
    };
  }
  if (id === "miracle") return { ...next, miracles: civ.miracles + 1 };
  if (id === "boom") return { ...next, population: civ.population * (1 + BOOM_GROWTH) };
  return next;
}

// The player's answer to the waiting event:
//   reconstruction: true (Yes: only for an owned one) or false (No);
//   catastrophe: an option id (see catastropheOptions), if affordable;
//   gift: one of its choices.
// An answer the civilization cannot give changes nothing.
export function resolveEvent(civ, answer) {
  const event = civ.pendingEvent;
  if (event === null) return civ;
  const done = { ...civ, pendingEvent: null };
  if (event.kind === "reconstruction") {
    const effect = reconstructionEffect(civ);
    if (answer === true) {
      return settle({ ...done, population: civ.population * effect.growth });
    }
    return settle({ ...done, population: civ.population - effect.loss });
  }
  if (event.kind === "catastrophe") {
    const option = catastropheOptions(civ, event.id).find((o) => o.id === answer);
    if (!option?.affordable) return civ;
    if (option.id === MIRACLE_OPTION) return settle({ ...done, miracles: civ.miracles - 1 });
    if (option.skill) {
      return settle({
        ...done,
        skills: { ...civ.skills, [option.skill]: civ.skills[option.skill] - option.amount },
      });
    }
    return settle({ ...done, population: civ.population - option.population });
  }
  if (event.kind === "gift") {
    if (!event.choices.includes(answer)) return civ;
    return settle(applyGift(done, answer));
  }
  return civ;
}
