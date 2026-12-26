// Category levels: each currency column of the room tree (Culture,
// Geography, ...) has a level, starting at 1. A column's rooms earn
// levelOutput(level) of its currency every ARTICLES_PER_CURRENCY articles:
// 1, 2, 3, 4, 5, 6, 8, 11, 15, 21, ..., ×1.4 a level once that beats +1, so
// currency income keeps pace with the Reconstructions' prices. Levels are bought in
// Reasoning, at a price that multiplies by REASONING_EXPAND_GROWTH with each
// level, as Reasoning Capacity does with each Expand (see reasoning.js), so
// one Expand a level keeps the next level in reach to the end; the save
// keeps them in purchasedItems as `level-<currency>-<level>`.

import { ARTICLES_PER_CURRENCY } from "./categoryChoices.js";
import { REASONING_EXPAND_GROWTH } from "./reasoning.js";

// Lvl 3 (152) costs more than the starting Reasoning Capacity (150), so it
// takes an Expand.
export const LEVEL_STARTING_COST = 105;
const LEVEL_COST_GROWTH = REASONING_EXPAND_GROWTH;
export const LEVEL_OUTPUT_GROWTH = 1.4;

function levelId(currencyId, level) {
  return `level-${currencyId}-${level}`;
}

export function categoryLevel(currencyId, purchasedItems = {}) {
  let level = 1;
  while (purchasedItems[levelId(currencyId, level + 1)]) level += 1;
  return level;
}

// Currency earned every ARTICLES_PER_CURRENCY articles at `level`: whole
// numbers, so balances stay exact to the hundredth, and never less than the
// level, so every level earns more than the last.
export function levelOutput(level) {
  return Math.max(level, Math.round(LEVEL_OUTPUT_GROWTH ** (level - 1)));
}

// What a column's rooms earn every ARTICLES_PER_CURRENCY articles now.
export function categoryOutput(currencyId, purchasedItems = {}) {
  return levelOutput(categoryLevel(currencyId, purchasedItems));
}

// The card that raises `currency` to its next level.
export function nextLevelCard(currency, purchasedItems) {
  const next = categoryLevel(currency.id, purchasedItems) + 1;
  return {
    id: levelId(currency.id, next),
    title: "Lvl Up",
    category: "category-level",
    desc: `+${levelOutput(next - 1)}→${levelOutput(next)} ${currency.name} every ${ARTICLES_PER_CURRENCY} articles`,
    cost: {},
    reasoning: Math.round(LEVEL_STARTING_COST * LEVEL_COST_GROWTH ** (next - 2)),
  };
}
