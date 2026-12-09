// Inspiration: spent, with category currencies, on the Wisdom entries of
// the Reconstructions timeline. It fills by itself over time, up to a
// maximum. Shop upgrades, which unlock with the Reconstructions tab, raise
// the maximum and the rate; both follow from the upgrades bought, which the
// save keeps in purchasedItems.

export const INSPIRATION_RATE = 10; // per second, before upgrades
export const INSPIRATION_START_MAX = 1000;

// The two repeatable shop upgrades, bought in Knowledge at a price that
// rises with each one bought.
const UPGRADES = {
  max: {
    idPrefix: "inspiration-max",
    title: "Increase Max Inspiration",
    desc: "Raises max Inspiration by 1,000.",
    step: 1000,
    startingCost: 500,
    costMultiplier: 1.5,
  },
  gain: {
    idPrefix: "inspiration-gain",
    title: "Increase Inspiration Gain",
    desc: "+10 Inspiration per second.",
    step: 10,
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

export function inspirationMax(purchasedItems) {
  return (
    INSPIRATION_START_MAX +
    UPGRADES.max.step * upgradesBought("max", purchasedItems)
  );
}

export function inspirationRate(purchasedItems) {
  return (
    INSPIRATION_RATE +
    UPGRADES.gain.step * upgradesBought("gain", purchasedItems)
  );
}

function upgradeCard(kind, number) {
  const upgrade = UPGRADES[kind];
  return {
    id: `${upgrade.idPrefix}-${number}`,
    title: upgrade.title,
    category: "inspiration",
    desc: upgrade.desc,
    cost: Math.round(
      upgrade.startingCost * upgrade.costMultiplier ** (number - 1),
    ),
  };
}

// The next Increase Max Inspiration and Increase Inspiration Gain entries.
export function nextInspirationCards(purchasedItems) {
  return ["max", "gain"].map((kind) =>
    upgradeCard(kind, upgradesBought(kind, purchasedItems) + 1),
  );
}

// Adds `seconds` of growth to the save's Inspiration at `rate`, stopping at
// `max`. Returns whether the balance changed.
export function advanceInspiration(game, seconds, { rate, max }) {
  const current = game.inspiration;
  if (!(seconds > 0) || current >= max) return false;
  game.inspiration = Math.min(max, current + rate * seconds);
  return true;
}
