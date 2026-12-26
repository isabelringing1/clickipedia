// Upgrades for the Geneses tab, paid for in Wisdom (which civilizations
// earn) and shown under Reasoning in the left column. Each line is bought in
// order; the save keeps them in purchasedItems as `<idPrefix>-<number>`.
//   Mastery     +MASTERY_SKILLS skills to hand out and +MASTERY_POPULATION
//               starting Population, as many times as the player likes:
//               each costs more Wisdom (masteryCost).

import { START_POPULATION } from "./civilization.js";

// How many skills a civilization can be given before any Mastery, and what
// each Mastery adds to them and to its starting Population: the two stay
// equal.
export const BASE_SKILLS = 10;
export const MASTERY_SKILLS = 10;
export const MASTERY_POPULATION = 10;

// The Wisdom the `number`th Mastery costs: MASTERY_COST_FIRST, ×
// MASTERY_COST_GROWTH for each one after, kept to whole Wisdom below 100
// and to three significant figures above. Each one makes civilizations last
// longer and so earn more Wisdom (and more again at each new level); prices
// growing faster than that keep the line from running away.
export const MASTERY_COST_FIRST = 50;
export const MASTERY_COST_GROWTH = 1.08;

export function masteryCost(number) {
  const raw = MASTERY_COST_FIRST * MASTERY_COST_GROWTH ** (number - 1);
  // Three figures from 100 up, so each one costs more than the last.
  const unit = raw < 100 ? 1 : 10 ** (Math.floor(Math.log10(raw)) - 2);
  return Math.round(raw / unit) * unit;
}

const UPGRADES = {
  mastery: {
    idPrefix: "genesis-mastery",
    title: "Mastery",
    cost: masteryCost,
    desc: () => `+${MASTERY_SKILLS} Skills and +${MASTERY_POPULATION} Population.`,
  },
};

export const GENESIS_UPGRADE_KINDS = Object.keys(UPGRADES);

export function genesisUpgradesBought(kind, purchasedItems = {}) {
  const { idPrefix } = UPGRADES[kind];
  let count = 0;
  while (purchasedItems[`${idPrefix}-${count + 1}`]) count += 1;
  return count;
}

// How many skills a civilization can be given.
export function skillBudget(purchasedItems) {
  return (
    BASE_SKILLS +
    MASTERY_SKILLS * genesisUpgradesBought("mastery", purchasedItems)
  );
}

// The Population a civilization starts with.
export function startPopulation(purchasedItems) {
  return (
    START_POPULATION +
    MASTERY_POPULATION * genesisUpgradesBought("mastery", purchasedItems)
  );
}

// The next card of `kind`: there is always one more.
export function nextGenesisUpgrade(kind, purchasedItems) {
  const upgrade = UPGRADES[kind];
  const number = genesisUpgradesBought(kind, purchasedItems) + 1;
  return {
    id: `${upgrade.idPrefix}-${number}`,
    number,
    title: `${upgrade.title} ${number}`,
    category: "genesis",
    desc: upgrade.desc(number),
    resource: "wisdom",
    cost: upgrade.cost(number),
  };
}
