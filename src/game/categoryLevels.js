// Category levels: each currency column of the room tree (Culture,
// Geography, ...) has a level, starting at 1. A column's rooms earn `level`
// of its currency every ARTICLES_PER_CURRENCY articles. Levels are bought in
// Effort, at a price that rises with each level; the save keeps them in
// purchasedItems as `level-<currency>-<level>`.

import { ARTICLES_PER_CURRENCY } from "./categoryChoices.js";

const LEVEL_STARTING_COST = 1500;
const LEVEL_COST_MULTIPLIER = 1.6;

function levelId(currencyId, level) {
  return `level-${currencyId}-${level}`;
}

export function categoryLevel(currencyId, purchasedItems = {}) {
  let level = 1;
  while (purchasedItems[levelId(currencyId, level + 1)]) level += 1;
  return level;
}

// The card that raises `currency` to its next level.
export function nextLevelCard(currency, purchasedItems) {
  const next = categoryLevel(currency.id, purchasedItems) + 1;
  return {
    id: levelId(currency.id, next),
    title: `+1 ${currency.name} Lvl`,
    category: "category-level",
    desc: `+${next} ${currency.name} every ${ARTICLES_PER_CURRENCY} articles`,
    cost: {},
    effort: Math.round(LEVEL_STARTING_COST * LEVEL_COST_MULTIPLIER ** (next - 2)),
  };
}
