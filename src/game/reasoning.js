// Reasoning: spent, with category currencies, on the Wisdom entries of
// the Reconstructions timeline and on category levels. The player earns it
// by pressing Think, one at a time, up to a maximum (Reasoning Capacity).
// Two shop upgrades, which unlock with Reasoning and are paid for in
// Knowledge, change that; both follow from the upgrades
// bought, which the save keeps in purchasedItems:
//   Auto Thinker  each one earns one Reasoning every five seconds.
//   Expand        each one multiplies the capacity by REASONING_EXPAND_GROWTH.
//
// Capacity multiplies, because the prices Reasoning pays multiply too (see
// wisdomCards.js and categoryLevels.js).

// The first Reconstructions' Reasoning prices fit it, so the first needs no
// Expand.
export const REASONING_START_MAX = 150;
// The Auto Thinker is offered once the player first holds this much
// Reasoning (see thinkerRevealable).
export const THINKER_REVEAL_REASONING = 30;
// Reasoning a press of Think earns.
export const THINK_AMOUNT = 1;
// Per second, per Auto Thinker.
export const THINKER_RATE = 1 / 5;
// About two Expands every three Reconstructions keep up with their ×1.2.
export const REASONING_EXPAND_GROWTH = 1.45;

// An upgrade is offered once the player holds this share of its price in
// Knowledge (see reasoningUpgradeShown).
export const REASONING_REVEAL_SHARE = 0.6;
// The first Expand is offered once the player first holds this much
// Reasoning.
export const FIRST_EXPAND_REVEAL_REASONING = 100;
// After an Expand is bought, the next is not offered for this long.
export const EXPAND_COOLDOWN_MS = 60 * 1000;

const UPGRADES = {
  expand: {
    idPrefix: "reasoning-expand",
    title: "Expand Reasoning",
    // Its description names the capacity it adds (see upgradeCard). Dear
    // from the start, so each one is a goal; ×1.5 keeps the late ones
    // within reach of Knowledge.
    startingCost: 600,
    costMultiplier: 1.5,
  },
  thinker: {
    idPrefix: "reasoning-thinker",
    title: "Auto Thinker",
    desc: "+1 Reasoning every 5 seconds.",
    startingCost: 50,
    // Gentle enough that a few early ones are in reach.
    costMultiplier: 1.6,
  },
};

function upgradesBought(kind, purchasedItems = {}) {
  const { idPrefix } = UPGRADES[kind];
  let count = 0;
  while (purchasedItems[`${idPrefix}-${count + 1}`]) count += 1;
  return count;
}

// Rounded to the nearest 10, so the capacity always ends in 0.
function capacityAfter(expands) {
  return (
    Math.round((REASONING_START_MAX * REASONING_EXPAND_GROWTH ** expands) / 10) *
    10
  );
}

export function reasoningMax(purchasedItems) {
  return capacityAfter(upgradesBought("expand", purchasedItems));
}

// Per second.
export function reasoningRate(purchasedItems) {
  return THINKER_RATE * upgradesBought("thinker", purchasedItems);
}

export function autoThinkers(purchasedItems) {
  return upgradesBought("thinker", purchasedItems);
}

// Whether an upgrade's card is shown: once `knowledge` reaches
// REASONING_REVEAL_SHARE of its price, or ever after once `revealed`.
export function reasoningUpgradeShown(card, knowledge, revealed = false) {
  return revealed || knowledge >= card.cost * REASONING_REVEAL_SHARE;
}

// Whether the Auto Thinker is ready to be revealed: once the player holds
// THINKER_REVEAL_REASONING.
export function thinkerRevealable(reasoning) {
  return reasoning >= THINKER_REVEAL_REASONING;
}

// Whether the next Expand, `card`, is ready to be revealed. The first once
// the player holds FIRST_EXPAND_REVEAL_REASONING Reasoning; the rest not
// within EXPAND_COOLDOWN_MS of the last one bought (`lastBoughtAt`, a
// Date.now() time, or null), and once `knowledge` reaches its share of the
// price.
export function expandRevealable(
  card,
  { knowledge = 0, reasoning = 0, lastBoughtAt = null, now = Date.now() } = {},
) {
  if (card.number === 1) return reasoning >= FIRST_EXPAND_REVEAL_REASONING;
  return (
    expandCooldownEnds(lastBoughtAt) <= now &&
    reasoningUpgradeShown(card, knowledge)
  );
}

export function expandCooldownEnds(lastBoughtAt) {
  return Number.isFinite(lastBoughtAt) ? lastBoughtAt + EXPAND_COOLDOWN_MS : 0;
}

function upgradeCard(kind, number) {
  const upgrade = UPGRADES[kind];
  const cost = Math.round(
    upgrade.startingCost * upgrade.costMultiplier ** (number - 1),
  );
  return {
    id: `${upgrade.idPrefix}-${number}`,
    number,
    title: upgrade.title,
    category: "reasoning",
    desc:
      kind === "expand"
        ? `+${(capacityAfter(number) - capacityAfter(number - 1)).toLocaleString("en")} Capacity.`
        : upgrade.desc,
    // Priced in Knowledge.
    resource: "knowledge",
    cost,
  };
}

// The next Expand and Auto Thinker entries.
export function nextReasoningCards(purchasedItems) {
  return {
    expand: upgradeCard("expand", upgradesBought("expand", purchasedItems) + 1),
    thinker: upgradeCard(
      "thinker",
      upgradesBought("thinker", purchasedItems) + 1,
    ),
  };
}

// A press of Think: adds THINK_AMOUNT to the save's Reasoning, up to `max`.
// Returns whether the balance changed.
export function think(game, max) {
  if (!(game.reasoning < max)) return false;
  game.reasoning = Math.min(max, game.reasoning + THINK_AMOUNT);
  return true;
}

// Adds `seconds` of growth to the save's Reasoning at `rate`, stopping at
// `max`. Returns whether the balance changed.
export function advanceReasoning(game, seconds, { rate, max }) {
  const current = game.reasoning;
  if (!(seconds > 0) || !(rate > 0) || current >= max) return false;
  game.reasoning = Math.min(max, current + rate * seconds);
  return true;
}
