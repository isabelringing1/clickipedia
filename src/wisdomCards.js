// Entries on the Reconstructions timeline, paid for in category currencies
// and Reasoning. Each grants Knowledge (see knowledgeReward), and owning one
// lets a civilization on the Geneses tab pass its event (see
// civilization.js); Wisdom comes from those civilizations, not from the
// entries.
// Each is [skill, year, cost, flavor text]; the year is when it arrived
// (negative for BCE; a guess for the future ones), and the flavor text is
// the Wikipedia short description of the skill's article. Currencies (see
// game/currencies.js):
//   culture    Culture
//   geography  Geography
//   history    H&S (History and Society)
//   stem       STEM
//
// They are in chronological order, from Fire to Interstellar Travel, three to
// each era of the Geneses tab (see cardEra in civilization.js), and are
// bought in that order: only the first not yet bought can be bought. Keep the
// list cheapest first. Renaming an entry is safe; changing its id forgets
// whether a save already bought it.
//
// Each entry's currency prices total about 17 × 1.5^(index − 2) up to
// Writing, then climb ×1.35 an entry (about 85,000 for the last), except the
// first two, cheaper so the first Reconstructions come quickly (3 for Fire,
// 8 for Oral tradition), rounded to two significant figures: Epiphanies
// speed up every Auto and category levels multiply it too, so prices climb
// steeply to stay a decision. The later Epiphanies are dear (see
// vitalArticles.js), so the climb eases after Writing to keep the last
// Reconstruction about three and a half hours in for a regular player.
// Every category's rooms run dry in the end, and the whole list costs well
// under half of a regular player's lifetime currency, leaving the rest for
// Geneses skills.
//
// Each entry asks for one or two currencies, following its theme; only three
// (The Printing Press, Space Travel, Interstellar Travel) ask for three, and
// none for all four. Asking for fewer currencies piles more onto each, which
// is why the curve above sits a little lower than an even four-way split
// would need. Together, the entries up to any point ask for the currencies
// in about the shares rooms earn them.
// Through Antiquity that is about even: rooms are offered a
// currency at a time, so every currency grows alike. From the Modern Era on,
// when the last entries ask for most of the game's currency and categories
// run dry, it follows how many articles each currency has left to open:
// about 36% Culture, 26% Geography, 24% STEM and 14% H&S. Culture and
// Geography have over 20 categories each; STEM has 12 and H&S 7, with the
// fewest articles, so their rooms run dry first. The journey model
// (tools/journey) is where these curves are tuned.

export const WISDOM_CARDS_SHOWN = 2;

// Knowledge granted by the entry at `index`: a boost toward the next
// Knowledge purchase (an Auto, a room, a Reasoning upgrade) without buying it
// outright. Starts at KNOWLEDGE_REWARD_START and grows ×KNOWLEDGE_REWARD_GROWTH
// an entry: 1,000 for Fire, 200,000 for the last. Rounded to two significant
// figures.
export const KNOWLEDGE_REWARD_START = 1000;
export const KNOWLEDGE_REWARD_GROWTH = 1.2;

export function knowledgeReward(index) {
  return twoFigures(KNOWLEDGE_REWARD_START * KNOWLEDGE_REWARD_GROWTH ** index);
}

function twoFigures(raw) {
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(raw)) - 1);
  return Math.round(raw / unit) * unit;
}

const ENTRIES = [
  // Prehistory
  ["Fire", -1_000_000, { history: 3 }, "Rapid and hot oxidation of a material."],
  ["Oral tradition", -50_000, { culture: 6, history: 2 }, "Culture preserved through speech and song."],
  ["Counting", -20_000, { stem: 20 }, "Finding the number of elements of a finite set."],
  // Stone Age
  ["Bow and Arrow", -10_000, { history: 14, culture: 11 }, "Ranged weapon system."],
  ["Agriculture", -9500, { geography: 27, stem: 12 }, "Cultivation of plants and animals to produce foods, fibers, fuels, and raw materials."],
  ["The Wheel", -3500, { stem: 35, culture: 23 }, "Circular component rotating on an axle."],
  // Bronze Age
  ["Writing", -3400, { culture: 52, history: 34 }, "Persistent representation of language."],
  ["Money", -2150, { history: 76, culture: 40 }, "Object or record accepted as payment."],
  ["Astronomy", -1200, { geography: 76, stem: 76 }, "Scientific study of celestial objects."],
  // Antiquity
  ["Democracy", -508, { history: 150, culture: 73 }, "Government system where political power lies with the people."],
  ["Geometry", -300, { geography: 140, culture: 140 }, "Branch of mathematics."],
  ["Libraries", -285, { culture: 190, history: 190 }, "Collection of books, materials and media."],
  // Middle Ages
  ["Algebra", 820, { stem: 410, history: 110 }, "Branch of mathematics."],
  ["Medicine", 1025, { stem: 480, history: 220 }, "Diagnosis, treatment, and prevention of illness."],
  ["The Printing Press", 1440, { culture: 370, history: 280, geography: 300 }, "Device to apply ink under pressure."],
  // Renaissance
  ["Circumnavigation", 1522, { geography: 660, history: 620 }, "Complete navigation around the Earth."],
  ["The Telescope", 1608, { stem: 870, geography: 870 }, "Instrument that makes distant objects appear magnified."],
  ["Gravity", 1687, { stem: 1200, culture: 1200 }, "Attraction of masses and energy."],
  // Industrial Age
  ["The Steam Engine", 1712, { stem: 1600, history: 1600 }, "Engine that uses steam to perform mechanical work."],
  ["Vaccination", 1796, { stem: 2800, history: 1500 }, "Administration of a vaccine to protect against disease."],
  ["Photography", 1826, { culture: 3200, geography: 2700 }, "Art and practice of creating images by recording light."],
  // Modern Era
  ["Relativity", 1905, { stem: 4300, culture: 3500 }, "Two interrelated physics theories by Albert Einstein."],
  ["Computing", 1945, { culture: 8500, history: 2000 }, "Activity involving calculations or computing machinery."],
  ["Space Travel", 1957, { geography: 7200, stem: 5000, history: 2200 }, "Flight into or through outer space."],
  // Transhumanist Age
  ["Artificial General Intelligence", 2040, { culture: 11_000, history: 8600 }, "Machine intelligence matching or surpassing a human's."],
  ["Human Genetic Enhancement", 2060, { stem: 13_000, culture: 13_000 }, "Technologies to genetically improve human bodies."],
  ["Molecular Nanotechnology", 2080, { geography: 27_000, stem: 8400 }, "Building structures atom by atom."],
  // Interstellar Era
  ["Cryonics", 2200, { culture: 24_000, history: 23_000 }, "Preservation of people at very low temperatures."],
  ["Dyson Sphere", 2400, { culture: 35_000, stem: 29_000 }, "Hypothetical megastructure around a star."],
  ["Interstellar Travel", 2600, { geography: 49_000, stem: 21_000, culture: 15_000 }, "Travel between stars or planetary systems."],
];

// Wikipedia articles whose title differs from the skill's, for the card's
// image on the Reconstructions timeline. Others use the skill minus "The".
const ARTICLES = {
  "Bow and Arrow": "Bow and arrow",
  Libraries: "Library",
  "The Printing Press": "Printing press",
  "The Steam Engine": "Steam engine",
  Relativity: "Theory of relativity",
  "Space Travel": "Spaceflight",
  "Human Genetic Enhancement": "Human genetic enhancement",
  "Artificial General Intelligence": "Artificial general intelligence",
  "Molecular Nanotechnology": "Molecular nanotechnology",
  "Interstellar Travel": "Interstellar travel",
  "Dyson Sphere": "Dyson sphere",
};

// Each entry from the third on also costs Reasoning, which stays hidden until
// the player has reconstructed REASONING_FREE_CARDS entries (see
// reasoningUnlocked in App.jsx). The first ones ask little
// (EARLY_REASONING_COSTS) and climb to the curve: from the fifth on,
// REASONING_FIRST_COST × REASONING_GROWTH^index, two significant figures, up
// to about 30,000 for the last. Expands multiply the capacity to keep up
// (see reasoning.js), and Epiphanies speed Auto Thinkers up +50% each, so
// the curve is gentle enough that Reasoning holds back few of the last
// entries (see the journey model, tools/journey).
export const REASONING_FREE_CARDS = 2;
export const EARLY_REASONING_COSTS = [0, 0, 50, 130];
export const REASONING_FIRST_COST = 150;
export const REASONING_GROWTH = 1.2;

export function reasoningCost(index) {
  if (index < EARLY_REASONING_COSTS.length) return EARLY_REASONING_COSTS[index];
  return twoFigures(REASONING_FIRST_COST * REASONING_GROWTH ** index);
}

const slug = (title) =>
  title
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// The last entry of the Modern Era: once it is bought the rest lie in the
// future, and the timeline's tab is named Extrapolations instead of
// Reconstructions (see timelineName).
export const LAST_PRESENT_CARD = "Space Travel";

// The index of the last entry of the Modern Era (see LAST_PRESENT_CARD);
// those after it are Extrapolations.
const LAST_PRESENT_INDEX = ENTRIES.findIndex(([skill]) => skill === LAST_PRESENT_CARD);

export const WISDOM_CARDS = ENTRIES.map(([skill, year, cost, desc], index) => ({
  id: `wisdom-${slug(skill)}`,
  skill,
  year,
  // Past the present day: bought by extrapolating, not reconstructing.
  future: index > LAST_PRESENT_INDEX,
  article: ARTICLES[skill] ?? skill.replace(/^The /, ""),
  title: skill,
  category: "wisdom",
  desc,
  cost,
  reasoning: reasoningCost(index),
  knowledge: knowledgeReward(index),
}));

// How an entry's buying is worded: Reconstruct / Reconstructed for the
// past, Extrapolate / Extrapolated for the future.
export function cardVerbs(card) {
  return card?.future
    ? { verb: "Extrapolate", done: "Extrapolated" }
    : { verb: "Reconstruct", done: "Reconstructed" };
}

export function timelineName(purchasedItems = {}) {
  const last = WISDOM_CARDS.find((card) => card.skill === LAST_PRESENT_CARD);
  return last && purchasedItems[last.id] ? "Extrapolations" : "Reconstructions";
}

// The next entries not yet bought, in list order.
export function nextWisdomCards(purchasedItems = {}, limit = WISDOM_CARDS_SHOWN) {
  return WISDOM_CARDS.filter((card) => !purchasedItems[card.id]).slice(0, limit);
}

export function canAffordCurrencies(cost, currencies = {}) {
  return Object.entries(cost).every(
    ([currency, amount]) => (currencies[currency] ?? 0) >= amount,
  );
}
