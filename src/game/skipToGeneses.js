// Debug: "Skip to Geneses" puts a save where a regular player is when their
// 5th Reconstruction opens the Geneses tab. The numbers are the journey
// model's (tools/journey, regular profile, median of 9 runs at the "Geneses
// tab" milestone, about 41 minutes in); re-read them from the model if the
// economy changes much.

import { categoryCurrency } from "./categoryChoices.js";
import { CURRENCIES } from "./currencies.js";
import { WISDOM_CARDS } from "../wisdomCards.js";

export const GENESES_SKIP = {
  // Reconstructions owned: the first 5.
  reconstructions: 5,
  // Rooms in all, Room 1 (Everything) included; every other one is given a
  // category, spread over the currencies as below.
  rooms: 11,
  roomsByCurrency: { culture: 3, stem: 3, history: 2, geography: 2 },
  autos: 49,
  thinkers: 8,
  expands: 2,
  // Every currency's category level.
  level: 3,
  knowledge: 1000,
  reasoning: 10,
  currencies: { culture: 55, geography: 2, history: 29, stem: 34 },
};

// The purchases a player has by then, on top of `purchasedItems`: the
// Auto Openers, Auto Thinkers, Expands, category levels and Reconstructions.
export function genesesSkipPurchases(purchasedItems = {}, skip = GENESES_SKIP) {
  const items = { ...purchasedItems };
  for (let n = 1; n <= skip.autos; n++) items[`auto-opener-${n}`] = true;
  for (let n = 1; n <= skip.thinkers; n++) items[`reasoning-thinker-${n}`] = true;
  for (let n = 1; n <= skip.expands; n++) items[`reasoning-expand-${n}`] = true;
  for (const { id } of CURRENCIES) {
    for (let level = 2; level <= skip.level; level++) items[`level-${id}-${level}`] = true;
  }
  for (const card of WISDOM_CARDS.slice(0, skip.reconstructions)) items[card.id] = true;
  return items;
}

// Of a room's category `choices`, the one whose currency is furthest short
// of `skip.roomsByCurrency`, given `have` (rooms per currency id so far).
export function pickSkipCategory(choices, have, skip = GENESES_SKIP) {
  let best = null;
  let bestShort = -Infinity;
  for (const choice of choices) {
    const currency = categoryCurrency(choice.category)?.id;
    const short = (skip.roomsByCurrency[currency] ?? 0) - (have[currency] ?? 0);
    if (short > bestShort) {
      best = choice;
      bestShort = short;
    }
  }
  return best;
}
