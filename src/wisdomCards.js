// Shop entries that each grant 1 Wisdom, paid for in category currencies:
//   culture    Bitcoins (Culture)
//   geography  Globes (Geography)
//   history    Coins (History and Society)
//   stem       Cells (STEM)
//
// They are offered in this order, at most WISDOM_CARDS_SHOWN at a time, so
// keep the list roughly cheapest first. Renaming an entry is safe; changing
// its id forgets whether a save already bought it.

export const WISDOM_CARDS_SHOWN = 2;
export const WISDOM_PER_CARD = 1;

const ENTRIES = [
  ["Fire", { history: 10, stem: 5 }],
  ["Whistling", { culture: 10 }],
  ["Storytelling", { culture: 15, history: 5 }],
  ["Counting", { stem: 15 }],
  ["Cave Painting", { culture: 15, history: 10 }],
  ["Agriculture", { geography: 10, stem: 10 }],
  ["The Wheel", { stem: 15, history: 10 }],
  ["Pottery", { culture: 15, stem: 10 }],
  ["Sign Language", { culture: 20, history: 10 }],
  ["Writing", { history: 20, culture: 15 }],
  ["Astronomy", { stem: 25, geography: 10 }],
  ["Sailing", { geography: 25, stem: 10 }],
  ["Money", { history: 30, culture: 10 }],
  ["Cartography", { geography: 35, stem: 10 }],
  ["Philosophy", { culture: 30, history: 20 }],
  ["Geometry", { stem: 40, history: 5 }],
  ["Democracy", { history: 45, culture: 10 }],
  ["Medicine", { stem: 40, history: 15 }],
  ["Theater", { culture: 45, history: 10 }],
  ["The Calendar", { stem: 30, history: 20, geography: 10 }],
  ["The Silk Road", { geography: 45, history: 25, culture: 10 }],
  ["Algebra", { stem: 60, history: 10 }],
  ["Libraries", { culture: 40, history: 40 }],
  ["The Printing Press", { history: 40, stem: 30, culture: 20 }],
  ["Circumnavigation", { geography: 80, history: 30 }],
  ["The Telescope", { stem: 70, geography: 15 }],
  ["Gravity", { stem: 90 }],
  ["Opera", { culture: 80, history: 20 }],
  ["Space Travel", { stem: 100, history: 20 }],
  ["Vaccination", { stem: 90, history: 30 }],
  ["Evolution", { stem: 100, geography: 30 }],
  ["The Encyclopedia", { culture: 40, history: 40, stem: 40, geography: 40 }],
  ["The Steam Engine", { stem: 80, history: 50 }],
  ["Photography", { culture: 70, stem: 50 }],
  ["Abolition", { history: 120, culture: 30 }],
  ["Electricity", { stem: 140 }],
  ["The Telephone", { stem: 100, culture: 40, geography: 20 }],
  ["Flight", { stem: 120, geography: 50 }],
  ["Jazz", { culture: 140, history: 30 }],
  ["Polar Exploration", { geography: 160, stem: 30 }],
  ["Relativity", { stem: 200 }],
  ["Cinema", { culture: 160, stem: 40 }],
  ["Antibiotics", { stem: 180, history: 40 }],
  ["Human Rights", { history: 200, culture: 60, geography: 40 }],
  ["Computing", { stem: 240, culture: 30 }],
  ["Plate Tectonics", { geography: 200, stem: 100 }],
  ["DNA Sequencing", { stem: 320, history: 40 }],
  ["The Internet", { stem: 280, culture: 120, geography: 60 }],
  ["The Moon Landing", { stem: 350, geography: 80, history: 80 }],
  ["Machine Translation", { culture: 300, stem: 250, geography: 100 }],
];

const slug = (title) =>
  title
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const WISDOM_CARDS = ENTRIES.map(([title, cost]) => ({
  id: `wisdom-${slug(title)}`,
  title,
  category: "wisdom",
  desc: `Grants ${WISDOM_PER_CARD} Wisdom.`,
  cost,
}));

// The next entries not yet bought, in list order.
export function nextWisdomCards(purchasedItems = {}, limit = WISDOM_CARDS_SHOWN) {
  return WISDOM_CARDS.filter((card) => !purchasedItems[card.id]).slice(0, limit);
}

export function canAffordCurrencies(cost, currencies = {}) {
  return Object.entries(cost).every(
    ([currency, amount]) => (currencies[currency] ?? 0) >= amount,
  );
}
