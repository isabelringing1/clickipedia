// The journey model's rules: every number of the economy the model plays by,
// read from the game's own modules so the model follows the game when its
// prices change. Geometric prices are kept as { start, mult } (recovered from
// the game's cost functions and checked against them), so the visual tool can
// turn the same levers the game's constants set.
//
// Nothing here runs a game: see ./engine.js.

import { WISDOM_CARDS } from "../../src/wisdomCards.js";
import { autoCard } from "../../src/shopCards.js";
import {
  BASE_ROOM_AUTO_LIMIT,
  MAX_AUTO_UPGRADES,
  ROOMS_REVEAL_AUTOS,
  maxAutoCard,
  nextRoomCost,
} from "../../src/game/autoRooms.js";
import {
  EFFORT_RATE,
  EFFORT_START_MAX,
  nextEffortCards,
} from "../../src/game/effort.js";
import { nextLevelCard } from "../../src/game/categoryLevels.js";
import { SECONDS_PER_AUTO_ARTICLE } from "../../src/game/automation.js";
import {
  ARTICLES_PER_CURRENCY,
  CATEGORY_START_ARTICLES,
  categoryCurrency,
} from "../../src/game/categoryChoices.js";
import { CURRENCIES } from "../../src/game/currencies.js";
import {
  EARLY_RANDOM_QUEST_DELAY_MS,
  RANDOM_QUEST_MAX_DELAY_MS,
  RANDOM_QUEST_MIN_DELAY_MS,
  RANDOM_QUEST_TIME_LIMIT_MS,
} from "../../src/game/quests.js";
import {
  VITAL_ARTICLE_COUNT,
  VITAL_BOOST_PER_ARTICLE,
  vitalArticleCost,
} from "../../src/game/vitalArticles.js";
import questData from "../../src/quests.json";

// Recovers a geometric price's start and multiplier from the game's cost
// function, then checks the formula against the first `checks` prices.
function geometric(name, costOf, { checks = 25 } = {}) {
  const start = costOf(1);
  const far = 40;
  const mult = Math.round((costOf(far) / start) ** (1 / (far - 1)) * 1000) / 1000;
  for (let n = 1; n <= checks; n += 1) {
    const ours = Math.round(start * mult ** (n - 1));
    const theirs = costOf(n);
    if (Math.abs(ours - theirs) > Math.max(1, theirs * 0.002)) {
      throw new Error(
        `journey rules: ${name} #${n} costs ${theirs} in the game, ${ours} in the model; its price is no longer geometric`,
      );
    }
  }
  return { start, mult };
}

const effortCards = (kind) => (n) => {
  const purchased = {};
  for (let i = 1; i < n; i += 1) purchased[`effort-${kind}-${i}`] = true;
  const [max, gain] = nextEffortCards(purchased);
  return (kind === "max" ? max : gain).cost;
};

const levelCost = (n) => {
  // The n-th level bought takes the column from level n to n + 1.
  const purchased = {};
  for (let level = 2; level <= n; level += 1) purchased[`level-stem-${level}`] = true;
  return nextLevelCard(CURRENCIES.find((c) => c.id === "stem"), purchased).effort;
};

// How many categories each currency has to unlock (rooms are offered only
// categories with a starting article).
const categoriesPerCurrency = {};
const categoryCurrencyMap = {};
for (const id of Object.keys(CATEGORY_START_ARTICLES)) {
  const currency = categoryCurrency(id)?.id ?? null;
  categoryCurrencyMap[id] = currency;
  if (currency) categoriesPerCurrency[currency] = (categoriesPerCurrency[currency] ?? 0) + 1;
}

export function defaultRules() {
  return {
    currencies: CURRENCIES.map(({ id, name, color }) => ({ id, name, color })),
    // Articles in the snapshot: opened articles can never pass it, and a
    // crawl finds fewer new ones as it fills.
    totalArticles: 7_000_000,
    secondsPerAutoArticle: SECONDS_PER_AUTO_ARTICLE,
    articlesPerCurrency: ARTICLES_PER_CURRENCY,
    auto: { ...geometric("Auto", (n) => autoCard(n).cost), trigger: autoCard(1).trigger },
    room: {
      ...geometric("Room", (n) => nextRoomCost(n)),
      baseLimit: BASE_ROOM_AUTO_LIMIT,
      revealAutos: ROOMS_REVEAL_AUTOS,
    },
    roomCapacity: {
      ...geometric("Room Capacity", (n) => maxAutoCard(n).cost),
      maxUpgrades: MAX_AUTO_UPGRADES,
    },
    effort: {
      rate: EFFORT_RATE,
      startMax: EFFORT_START_MAX,
      maxStep: 1000,
      // "multiply": each Max upgrade multiplies the maximum by maxMult
      // instead of adding maxStep (a lever for the visual tool).
      maxMode: "add",
      maxMult: 2,
      gainStep: 1,
      // "multiply": each Gain upgrade multiplies the rate by gainMult.
      gainMode: "add",
      gainMult: 1.5,
      max: geometric("Increase Max Effort", effortCards("max")),
      gain: geometric("Increase Effort Gain", effortCards("gain")),
    },
    level: geometric("Category level", levelCost),
    // "add": a column at level L earns L per hundred articles (the game);
    // "multiply": levelMult^(L-1) (a lever).
    levelMode: "add",
    levelMult: 1.5,
    wisdomCards: WISDOM_CARDS.map((card) => ({
      id: card.id,
      skill: card.skill,
      cost: { ...card.cost },
      effort: card.effort,
      wisdom: card.wisdom,
    })),
    // Scales every Wisdom card's Wisdom reward (a lever; rounded, at least 1).
    wisdomRewardScale: 1,
    // Scales every Wisdom card's currency and Effort price (levers).
    wisdomCurrencyScale: 1,
    wisdomEffortScale: 1,
    // The cards' currency prices: "game" uses each card's own prices;
    // "curve" keeps each card's mix of currencies but sets its total to
    // start × mult^(card − 1) (the game's run about ×1.21 a card).
    wisdomCurrency: { mode: "game", start: 5, mult: 1.21 },
    // The cards' Effort prices grow ×mult a card from start (the game's
    // EFFORT_FIRST_COST and EFFORT_GROWTH, recovered from the cards).
    wisdomEffort: {
      start: WISDOM_CARDS[0].effort,
      mult: Math.round((WISDOM_CARDS[40].effort / WISDOM_CARDS[0].effort) ** (1 / 40) * 1000) / 1000,
    },
    vital: {
      count: VITAL_ARTICLE_COUNT,
      costs: Array.from({ length: VITAL_ARTICLE_COUNT }, (_, i) => vitalArticleCost(i)),
      // Each Vital Article understood multiplies every production rate
      // (Autos' articles and Effort's fill) by 1 + boost.
      boost: VITAL_BOOST_PER_ARTICLE,
    },
    quests: {
      intro: questData.intro.map(({ id, reward, trigger }) => ({ id, reward, trigger })),
      timeLimit: RANDOM_QUEST_TIME_LIMIT_MS / 1000,
      minDelay: RANDOM_QUEST_MIN_DELAY_MS / 1000,
      maxDelay: RANDOM_QUEST_MAX_DELAY_MS / 1000,
      earlyDelay: EARLY_RANDOM_QUEST_DELAY_MS / 1000,
      // 0: the game's reward (an eighth of the articles ever opened); more:
      // that many minutes of the Autos' Knowledge income (a lever).
      rewardMinutes: 0,
    },
    categoriesPerCurrency,
    categoryCurrency: categoryCurrencyMap,
  };
}

// Sets `path` ("auto.mult", "vital.boost") in a copy of the rules.
export function withOverrides(rules, overrides = {}) {
  const copy = structuredClone(rules);
  for (const [path, value] of Object.entries(overrides)) {
    const keys = path.split(".");
    let target = copy;
    for (const key of keys.slice(0, -1)) {
      if (target[key] === undefined || typeof target[key] !== "object") {
        throw new Error(`journey rules: no lever ${path}`);
      }
      target = target[key];
    }
    const last = keys[keys.length - 1];
    if (!(last in target)) throw new Error(`journey rules: no lever ${path}`);
    target[last] = value;
  }
  return copy;
}
