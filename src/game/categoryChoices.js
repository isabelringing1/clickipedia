// Choosing a category for a new room: the player is offered three locked
// categories, each with a well-known starting article for its crawl.
//
// Starting articles are taken from Wikipedia's Vital Articles (Level 3, the
// 1,000 most essential articles) wherever that list has enough for the
// category; thinner categories are filled out with articles of about the
// same renown.

import topicCatalog from "../../topic-catalog.json";
import { CURRENCIES, CURRENCY_BY_TOPIC_INDEX } from "./currencies.js";

export const CATEGORY_CHOICE_COUNT = 3;
// A room earns one of its category's currency per this many articles opened,
// a hundredth at a time.
export const ARTICLES_PER_CURRENCY = 100;

// No starting article is the category's own name (nor a close variant of
// it, like "Film" for Films): the room starts somewhere inside its category.
export const CATEGORY_START_ARTICLES = {
  // Culture
  biography: ["William Shakespeare", "Albert Einstein", "Leonardo da Vinci"],
  women: ["Marie Curie", "Cleopatra", "Queen Victoria"],
  "food-and-drink": ["Bread", "Rice", "Coffee"],
  "internet-culture": ["Social media", "Meme", "YouTube"],
  linguistics: ["Language", "English language", "Writing system"],
  literature: ["Poetry", "Novel", "Homer"],
  media: ["Newspaper", "Photography", "Advertising"],
  books: ["Bible", "Quran", "Don Quixote"],
  entertainment: ["Circus", "Walt Disney", "Theme park"],
  films: ["Charlie Chaplin", "Hollywood", "Animation"],
  music: ["Ludwig van Beethoven", "Wolfgang Amadeus Mozart", "Johann Sebastian Bach"],
  radio: ["Broadcasting", "Guglielmo Marconi", "Podcast"],
  software: ["Operating system", "Microsoft Windows", "Linux"],
  television: ["Sitcom", "Soap opera", "News broadcasting"],
  "video-games": ["Super Mario", "Nintendo", "Tetris"],
  "performing-arts": ["Theatre", "Dance", "Opera"],
  "philosophy-and-religion": ["Plato", "Buddhism", "Christianity"],
  sports: ["Association football", "Olympic Games", "Basketball"],
  "visual-arts": ["Painting", "Sculpture", "Mona Lisa"],
  architecture: ["Great Wall of China", "Egyptian pyramids", "Colosseum"],
  "comics-and-anime": ["Superman", "Batman", "Osamu Tezuka"],
  fashion: ["Clothing", "Cotton", "Silk"],

  // Geography
  geographical: ["Mountain", "River", "Desert"],
  africa: ["Sahara", "Nile", "Lake Victoria"],
  "central-africa": ["Democratic Republic of the Congo", "Congo River", "Cameroon"],
  "eastern-africa": ["Ethiopia", "Kenya", "Mount Kilimanjaro"],
  "northern-africa": ["Egypt", "Morocco", "Algeria"],
  "southern-africa": ["Nelson Mandela", "Madagascar", "Zimbabwe"],
  "western-africa": ["Nigeria", "Ghana", "Mali Empire"],
  "central-america": ["Mexico", "Panama Canal", "Maya civilization"],
  "north-america": ["United States", "Canada", "New York City"],
  "south-america": ["Brazil", "Amazon River", "Argentina"],
  asia: ["Himalayas", "Silk Road", "Mount Everest"],
  "central-asia": ["Kazakhstan", "Uzbekistan", "Mongol Empire"],
  "east-asia": ["China", "Japan", "Korea"],
  "north-asia": ["Russia", "Siberia", "Lake Baikal"],
  "south-asia": ["India", "Pakistan", "Ganges"],
  "southeast-asia": ["Indonesia", "Vietnam", "Thailand"],
  "west-asia": ["Iran", "Turkey", "Mesopotamia"],
  europe: ["Danube", "Mediterranean Sea", "Alps"],
  "eastern-europe": ["Ukraine", "Poland", "Moscow"],
  "northern-europe": ["United Kingdom", "London", "Sweden"],
  "southern-europe": ["Italy", "Ancient Rome", "Ancient Greece"],
  "western-europe": ["France", "Germany", "Paris"],
  oceania: ["Australia", "New Zealand", "Pacific Ocean"],

  // History and Society
  "business-and-economics": ["Money", "Capitalism", "Trade"],
  education: ["University", "School", "Literacy"],
  history: ["Industrial Revolution", "Renaissance", "Ancient Egypt"],
  "military-and-warfare": ["World War II", "World War I", "Napoleon"],
  "politics-and-government": ["Democracy", "United Nations", "Constitution"],
  society: ["Family", "City", "Human rights"],
  transportation: ["Automobile", "Train", "Aircraft"],

  // STEM
  stem: ["Science", "Scientific method", "Isaac Newton"],
  biology: ["Evolution", "Photosynthesis", "DNA"],
  chemistry: ["Atom", "Water", "Periodic table"],
  computing: ["Internet", "Alan Turing", "Algorithm"],
  "earth-and-environment": ["Climate change", "Ocean", "Volcano"],
  engineering: ["Electricity", "Machine", "Bridge"],
  "libraries-and-information": ["Encyclopedia", "Printing press", "Book"],
  mathematics: ["Number", "Geometry", "Pythagorean theorem"],
  "medicine-and-health": ["Disease", "Vaccine", "Heart"],
  physics: ["Gravity", "Light", "Energy"],
  space: ["Sun", "Moon", "Solar System"],
  technology: ["Wheel", "Telephone", "Incandescent light bulb"],
};

const TOPIC_INDEX_BY_ID = new Map(
  topicCatalog.topics.map((topic, index) => [topic.id, index]),
);

// The currency a category's rooms generate, or null when it has none.
export function categoryCurrency(categoryId) {
  const topicIndex = TOPIC_INDEX_BY_ID.get(categoryId);
  const id = topicIndex === undefined ? null : CURRENCY_BY_TOPIC_INDEX[topicIndex];
  return CURRENCIES.find((currency) => currency.id === id) ?? null;
}

// Each currency's growth per second from the rooms generating it: every
// ARTICLES_PER_CURRENCY articles a room's Autos open earn the currency's
// level (`levelOf(currencyId)`, 1 when not given).
export function currencyRates(autoRooms, perAutoRate, levelOf = () => 1) {
  const rates = {};
  for (const room of autoRooms) {
    const currency = room.category ? categoryCurrency(room.category) : null;
    if (!currency) continue;
    rates[currency.id] =
      (rates[currency.id] ?? 0) +
      (perAutoRate(room.autos) * levelOf(currency.id)) / ARTICLES_PER_CURRENCY;
  }
  return rates;
}

function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

// Chance that the three choices generate three different currencies; the
// rest of the time two share a currency and the third differs. All three
// never share one unless only one currency has categories left.
export const ALL_DIFFERENT_CHANCE = 0.7;

function takeRandom(list, random) {
  return list.splice(Math.floor(random() * list.length), 1)[0];
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Picks CATEGORY_CHOICE_COUNT categories from `ids` whose currencies follow
// `sizes` (e.g. [1, 1, 1] or [2, 1]: how many share each currency), or null
// when the ids can't make that pattern.
function pickByCurrency(ids, sizes, random) {
  const groups = new Map();
  for (const id of ids) {
    const key = categoryCurrency(id)?.id ?? null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(id);
  }
  const available = [...groups.values()].map((group) => [...group]);
  const picked = [];
  // Largest share first, so the pair goes to a currency that can hold it.
  for (const size of sizes) {
    const fits = available.filter((group) => group.length >= size);
    if (fits.length === 0) return null;
    const group = takeRandom(fits, random);
    available.splice(available.indexOf(group), 1);
    for (let n = 0; n < size; n += 1) picked.push(takeRandom(group, random));
  }
  return picked;
}

// Up to three categories not yet unlocked (nor offered by another room),
// each with a starting article chosen at random from its list. Usually
// (ALL_DIFFERENT_CHANCE) each generates a different currency, otherwise two
// share one; the other pattern is used when the locked categories left
// can't make the rolled one.
export function rollCategoryChoices(
  unlockedIds,
  { random = Math.random, exclude = new Set() } = {},
) {
  const pool = topicCatalog.topics
    .map((topic) => topic.id)
    .filter((id) => !unlockedIds.has(id) && CATEGORY_START_ARTICLES[id]);
  const preferred = pool.filter((id) => !exclude.has(id));
  const patterns =
    random() < ALL_DIFFERENT_CHANCE ? [[1, 1, 1], [2, 1]] : [[2, 1], [1, 1, 1]];
  let categories = null;
  for (const source of [preferred, pool]) {
    for (const sizes of patterns) {
      categories ??= pickByCurrency(source, sizes, random);
    }
  }
  // Too few currencies left for either pattern: any categories will do.
  if (!categories) {
    const source = preferred.length >= CATEGORY_CHOICE_COUNT ? preferred : pool;
    const remaining = [...source];
    categories = [];
    while (categories.length < CATEGORY_CHOICE_COUNT && remaining.length > 0) {
      categories.push(takeRandom(remaining, random));
    }
  }
  return shuffle(categories, random).map((category) => ({
    category,
    title: pick(CATEGORY_START_ARTICLES[category], random),
  }));
}
