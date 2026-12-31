// Upgrades for the Geneses tab, paid for in Wisdom (which civilizations
// earn) and shown under Reasoning in the left column. Each line is bought in
// order, as many times as the player likes, each card costing more Wisdom
// than the last; the save keeps them in purchasedItems as
// `<idPrefix>-<number>`.
//   Training    +UPGRADE_SKILLS skills to hand out (trainingCost).
//   Settlers    +UPGRADE_POPULATION starting Population (settlersCost).
// Mastery, which gave both at once, is no longer sold, but the Masteries a
// save already bought still count (see UPGRADES).

import { START_POPULATION } from "./civilization.js";

// How many skills a civilization can be given before any upgrade, and what
// a Training adds to them; what a Settlers adds to its starting Population.
export const BASE_SKILLS = 10;
export const UPGRADE_SKILLS = 10;
export const UPGRADE_POPULATION = 10;

// Each line's `number`th card costs its first price × UPGRADE_COST_GROWTH
// for each one after, kept to whole Wisdom below 100 and to three
// significant figures above. Each one makes civilizations last longer and
// so earn more Wisdom (and more again at each new level); prices growing
// faster than that keep the lines from running away, and hold the 4,000-year
// win back to about five hours for a regular player, well after the last
// Reconstruction (see the journey model, tools/journey). The two lines start
// at half of what Mastery did, so a Training and a Settlers together cost
// what one Mastery did.
export const TRAINING_COST_FIRST = 25;
export const SETTLERS_COST_FIRST = 25;
export const UPGRADE_COST_GROWTH = 1.12;
// What Mastery cost, for saves that bought some.
export const MASTERY_COST_FIRST = 50;

function geometricCost(first, number) {
  const raw = first * UPGRADE_COST_GROWTH ** (number - 1);
  // Three figures from 100 up, so each one costs more than the last.
  const unit = raw < 100 ? 1 : 10 ** (Math.floor(Math.log10(raw)) - 2);
  return Math.round(raw / unit) * unit;
}

export const trainingCost = (number) => geometricCost(TRAINING_COST_FIRST, number);
export const settlersCost = (number) => geometricCost(SETTLERS_COST_FIRST, number);
export const masteryCost = (number) => geometricCost(MASTERY_COST_FIRST, number);

// Every line a save may hold, with what each card adds: `skills` to the
// skill budget, `population` to the starting Population. Only the lines in
// GENESIS_UPGRADE_KINDS are sold.
const UPGRADES = {
  training: {
    idPrefix: "genesis-training",
    title: "Training",
    cost: trainingCost,
    skills: UPGRADE_SKILLS,
    population: 0,
    desc: () => `+${UPGRADE_SKILLS} Skills.`,
  },
  settlers: {
    idPrefix: "genesis-settlers",
    title: "Growth",
    cost: settlersCost,
    skills: 0,
    population: UPGRADE_POPULATION,
    desc: () => `+${UPGRADE_POPULATION} Population.`,
  },
  mastery: {
    idPrefix: "genesis-mastery",
    title: "Mastery",
    cost: masteryCost,
    skills: UPGRADE_SKILLS,
    population: UPGRADE_POPULATION,
    desc: () => `+${UPGRADE_SKILLS} Skills and +${UPGRADE_POPULATION} Population.`,
  },
};

// The lines on sale, in the order the shop shows them.
export const GENESIS_UPGRADE_KINDS = ["training", "settlers"];

// What one card of each line adds, for the journey model.
export const GENESIS_UPGRADE_EFFECTS = Object.fromEntries(
  Object.entries(UPGRADES).map(([kind, { skills, population }]) => [kind, { skills, population }]),
);

export function genesisUpgradesBought(kind, purchasedItems = {}) {
  const { idPrefix } = UPGRADES[kind];
  let count = 0;
  while (purchasedItems[`${idPrefix}-${count + 1}`]) count += 1;
  return count;
}

function totalEffect(effect, purchasedItems) {
  return Object.entries(UPGRADES).reduce(
    (sum, [kind, upgrade]) => sum + upgrade[effect] * genesisUpgradesBought(kind, purchasedItems),
    0,
  );
}

// How many skills a civilization can be given.
export function skillBudget(purchasedItems) {
  return BASE_SKILLS + totalEffect("skills", purchasedItems);
}

// The Population a civilization starts with.
export function startPopulation(purchasedItems) {
  return START_POPULATION + totalEffect("population", purchasedItems);
}

// The cheapest first card of any line on sale.
export function cheapestFirstUpgradeCost() {
  return Math.min(...GENESIS_UPGRADE_KINDS.map((kind) => UPGRADES[kind].cost(1)));
}

// The next card of `kind`: there is always one more.
export function nextGenesisUpgrade(kind, purchasedItems) {
  const upgrade = UPGRADES[kind];
  const number = genesisUpgradesBought(kind, purchasedItems) + 1;
  return {
    id: `${upgrade.idPrefix}-${number}`,
    number,
    title: upgrade.title,
    category: "genesis",
    desc: upgrade.desc(number),
    resource: "wisdom",
    cost: upgrade.cost(number),
  };
}
