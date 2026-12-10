// Entries on the Reconstructions timeline that each grant Wisdom (more for
// each later entry; see wisdomReward), paid for in category currencies.
// Each is [skill, cost, flavor text]; the flavor text is the Wikipedia short
// description of the skill's article. Currencies:
//   culture    Bitcoins (Culture)
//   geography  Globes (Geography)
//   history    Coins (History and Society)
//   stem       Cells (STEM)
//
// They are in chronological order, from Fire to the present day, and are
// bought in that order: only the first not yet bought can be bought. Keep the
// list roughly cheapest first. Renaming an entry is safe; changing
// its id forgets whether a save already bought it.

export const WISDOM_CARDS_SHOWN = 2;

// Wisdom granted by the entry at `index`: WISDOM_REWARD_START, growing
// ×1.3 every five entries, the same ×1.3 as each Vital Article's price
// (game/vitalArticles.js), so one comes within reach about every five
// entries. 2 for the first entries, 26 for the last; 473 in all.
export const WISDOM_REWARD_START = 2;
const WISDOM_REWARD_GROWTH = 1.3 ** (1 / 5);

export function wisdomReward(index) {
  return Math.max(1, Math.round(WISDOM_REWARD_START * WISDOM_REWARD_GROWTH ** index));
}

const ENTRIES = [
  ["Fire", { history: 5 }, "Rapid and hot oxidation of a material."],
  ["Oral tradition", { culture: 5, history: 2 }, "Culture preserved through speech and song."],
  ["Units of Measurement", { stem: 7 }, "Quantity standard."],
  ["Counting", { stem: 9 }, "Finding the number of elements of a finite set."],
  ["Cave Painting", { culture: 6, history: 4 }, "Paintings, often prehistoric, on cave walls and ceilings."],
  ["Agriculture", { geography: 6, stem: 6 }, "Cultivation of plants and animals to produce foods, fibers, fuels, and raw materials."],
  ["The Wheel", { stem: 9, history: 6 }, "Circular component rotating on an axle."],
  ["Pottery", { culture: 11, stem: 7 }, "Craft of making objects from clay."],
  ["Sign Language", { culture: 15, history: 7 }, "Language that uses manual communication and body language to convey meaning."],
  ["Writing", { history: 16, culture: 12 }, "Persistent representation of language."],
  ["Astronomy", { stem: 25, geography: 9 }, "Scientific study of celestial objects."],
  ["Sailing", { geography: 30, stem: 11 }, "Propulsion of a vehicle by wind power."],
  ["Money", { history: 35, culture: 12 }, "Object or record accepted as payment."],
  ["Cartography", { geography: 45, stem: 13 }, "Study and practice of making maps."],
  ["Philosophy", { culture: 40, history: 30 }, "Study of general and fundamental questions."],
  ["Geometry", { stem: 75, history: 9 }, "Branch of mathematics."],
  ["Democracy", { history: 85, culture: 18 }, "Government system where political power lies with the people."],
  ["Medicine", { stem: 90, history: 35 }, "Diagnosis, treatment, and prevention of illness."],
  ["Theater", { culture: 120, history: 25 }, "Collaborative form of performing art."],
  ["The Calendar", { stem: 90, history: 60, geography: 30 }, "System for organizing days."],
  ["The Silk Road", { geography: 120, history: 65, culture: 25 }, "Historical network of Eurasian trade routes."],
  ["Algebra", { stem: 220, history: 35 }, "Branch of mathematics."],
  ["Libraries", { culture: 160, history: 160 }, "Collection of books, materials and media."],
  ["The Printing Press", { history: 170, stem: 130, culture: 85 }, "Device to apply ink under pressure."],
  ["Circumnavigation", { geography: 330, history: 120 }, "Complete navigation around the Earth."],
  ["The Telescope", { stem: 450, geography: 95 }, "Instrument that makes distant objects appear magnified."],
  ["Gravity", { stem: 660 }, "Attraction of masses and energy."],
  ["Opera", { culture: 640, history: 160 }, "Art form combining sung text and musical score in a theatrical setting."],
  ["Space Travel", { stem: 800, history: 160 }, "Flight into or through outer space."],
  ["Vaccination", { stem: 870, history: 290 }, "Administration of a vaccine to protect against disease."],
  ["Evolution", { stem: 1100, geography: 320 }, "Change in the heritable characteristics of populations."],
  ["The Encyclopedia", { culture: 420, history: 420, stem: 420, geography: 420 }, "Type of reference work."],
  ["The Steam Engine", { stem: 1300, history: 790 }, "Engine that uses steam to perform mechanical work."],
  ["Photography", { culture: 1400, stem: 1000 }, "Art and practice of creating images by recording light."],
  ["Abolition", { history: 2400, culture: 600 }, "Movement to end slavery."],
  ["Electricity", { stem: 3600 }, "Phenomena related to electric charge."],
  ["The Telephone", { stem: 2700, culture: 1100, geography: 540 }, "Telecommunications device."],
  ["Flight", { stem: 3700, geography: 1500 }, "Movement of an object through air."],
  ["Jazz", { culture: 5200, history: 1100 }, "Music genre."],
  ["Polar Exploration", { geography: 6400, stem: 1200 }, "Scientific exploration and research of Arctic and/or Antarctic regions."],
  ["Relativity", { stem: 9200 }, "Two interrelated physics theories by Albert Einstein."],
  ["Cinema", { culture: 8900, stem: 2200 }, "Visual art consisting of moving images."],
  ["Antibiotics", { stem: 11000, history: 2400 }, "Antimicrobial substance active against bacteria."],
  ["Human Rights", { history: 11000, culture: 3200, geography: 2200 }, "Fundamental rights belonging to all humans."],
  ["Computing", { stem: 17000, culture: 2200 }, "Activity involving calculations or computing machinery."],
  ["Plate Tectonics", { geography: 16000, stem: 7900 }, "Movement of Earth's lithosphere."],
  ["DNA Sequencing", { stem: 25000, history: 3200 }, "Process of determining the nucleic acid sequence."],
  ["The Internet", { stem: 21000, culture: 9000, geography: 4500 }, "Global system of connected computer networks."],
  ["The Moon Landing", { stem: 28000, geography: 6500, history: 6500 }, "Arrival of a spacecraft on the Moon's surface."],
  ["Machine Translation", { culture: 23000, stem: 19000, geography: 7700 }, "Computerized translation between natural languages."],
];

// Wikipedia articles whose title differs from the skill's, for the card's
// image on the Reconstructions timeline. Others use the skill minus "The".
const ARTICLES = {
  "Units of Measurement": "Unit of measurement",
  "Cave Painting": "Cave painting",
  "Sign Language": "Sign language",
  Theater: "Theatre",
  Libraries: "Library",
  "The Printing Press": "Printing press",
  "Space Travel": "Spaceflight",
  Abolition: "Abolitionism",
  "The Steam Engine": "Steam engine",
  "Polar Exploration": "Polar exploration",
  Relativity: "Theory of relativity",
  Cinema: "Film",
  Antibiotics: "Antibiotic",
  "Human Rights": "Human rights",
  "Plate Tectonics": "Plate tectonics",
  "DNA Sequencing": "DNA sequencing",
  "The Moon Landing": "Moon landing",
  "Machine Translation": "Machine translation",
};

// Each entry also costs Effort, rising by
// EFFORT_GROWTH per entry from EFFORT_FIRST_COST and
// rounded to two significant figures: 500 for Fire up to 1,100,000 for the
// last.
// Later costs pass the starting Effort maximum (1,000) on purpose;
// upgrades are to raise it.
const EFFORT_FIRST_COST = 500;
const EFFORT_GROWTH = 1.17;

export function effortCost(index) {
  const raw = EFFORT_FIRST_COST * EFFORT_GROWTH ** index;
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(raw)) - 1);
  return Math.round(raw / unit) * unit;
}

const slug = (title) =>
  title
    .toLocaleLowerCase("en")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const WISDOM_CARDS = ENTRIES.map(([skill, cost, desc], index) => ({
  id: `wisdom-${slug(skill)}`,
  skill,
  article: ARTICLES[skill] ?? skill.replace(/^The /, ""),
  title: `${skill} (+${wisdomReward(index)} Wisdom)`,
  category: "wisdom",
  desc,
  cost,
  effort: effortCost(index),
  wisdom: wisdomReward(index),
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
