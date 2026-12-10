// Effort: spent, with category currencies, on the Wisdom entries of
// the Reconstructions timeline. It fills by itself over time, up to a
// maximum. Shop upgrades, which unlock with the Reconstructions tab, raise
// the maximum and the rate; both follow from the upgrades bought, which the
// save keeps in purchasedItems.

export const EFFORT_RATE = 1; // per second, before upgrades
export const EFFORT_START_MAX = 1000;

// The two repeatable shop upgrades, bought in Knowledge at a price that
// rises with each one bought.
const UPGRADES = {
  max: {
    idPrefix: "effort-max",
    title: "Increase Max Effort",
    desc: "Raises max Effort by 1,000.",
    step: 1000,
    startingCost: 500,
    costMultiplier: 1.5,
  },
  gain: {
    idPrefix: "effort-gain",
    title: "Increase Effort Gain",
    desc: "+1 Effort per second.",
    step: 1,
    startingCost: 250,
    costMultiplier: 1.5,
  },
};

function upgradesBought(kind, purchasedItems = {}) {
  const { idPrefix } = UPGRADES[kind];
  let count = 0;
  while (purchasedItems[`${idPrefix}-${count + 1}`]) count += 1;
  return count;
}

export function effortMax(purchasedItems) {
  return (
    EFFORT_START_MAX +
    UPGRADES.max.step * upgradesBought("max", purchasedItems)
  );
}

export function effortRate(purchasedItems) {
  return (
    EFFORT_RATE +
    UPGRADES.gain.step * upgradesBought("gain", purchasedItems)
  );
}

function upgradeCard(kind, number) {
  const upgrade = UPGRADES[kind];
  return {
    id: `${upgrade.idPrefix}-${number}`,
    title: upgrade.title,
    category: "effort",
    desc: upgrade.desc,
    cost: Math.round(
      upgrade.startingCost * upgrade.costMultiplier ** (number - 1),
    ),
  };
}

// The next Increase Max Effort and Increase Effort Gain entries.
export function nextEffortCards(purchasedItems) {
  return ["max", "gain"].map((kind) =>
    upgradeCard(kind, upgradesBought(kind, purchasedItems) + 1),
  );
}

// Adds `seconds` of growth to the save's Effort at `rate`, stopping at
// `max`. Returns whether the balance changed.
export function advanceEffort(game, seconds, { rate, max }) {
  const current = game.effort;
  if (!(seconds > 0) || current >= max) return false;
  game.effort = Math.min(max, current + rate * seconds);
  return true;
}
