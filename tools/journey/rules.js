// The journey model's rules: every number of the economy the model plays by,
// read from the game's own modules so the model follows the game when its
// prices change. Geometric prices are kept as { start, mult } and linear ones
// as { start, step } (recovered from the game's cost functions and checked
// against them), so the visual tool can turn the same levers the game's
// constants set.
//
// Nothing here runs a game: see ./engine.js.

import {
  EARLY_REASONING_COSTS,
  KNOWLEDGE_REWARD_GROWTH,
  KNOWLEDGE_REWARD_START,
  REASONING_FIRST_COST,
  REASONING_FREE_CARDS,
  REASONING_GROWTH,
  WISDOM_CARDS,
  knowledgeReward,
} from "../../src/wisdomCards.js";
import { autoCard, FIRST_AUTO_COSTS } from "../../src/shopCards.js";
import {
  BASE_ROOM_AUTO_LIMIT,
  MAX_AUTO_UPGRADES,
  ROOM_CAPACITY_UPGRADES,
  ROOMS_REVEAL_AUTOS,
  maxAutoCard,
  nextRoomCost,
  ROOM_LATE_FROM,
  ROOM_LATE_MULTIPLIER,
} from "../../src/game/autoRooms.js";
import {
  EXPAND_COOLDOWN_MS,
  REASONING_EXPAND_GROWTH,
  REASONING_REVEAL_SHARE,
  REASONING_START_MAX,
  THINKER_RATE,
  THINKER_REVEAL_REASONING,
  FIRST_EXPAND_REVEAL_REASONING,
  THINK_AMOUNT,
  nextReasoningCards,
} from "../../src/game/reasoning.js";
import { LEVEL_OUTPUT_GROWTH, nextLevelCard } from "../../src/game/categoryLevels.js";
import { SECONDS_PER_AUTO_ARTICLE } from "../../src/game/automation.js";
import {
  ARTICLES_PER_CURRENCY,
  CATEGORY_START_ARTICLES,
  categoryCurrency,
} from "../../src/game/categoryChoices.js";
import { CURRENCIES } from "../../src/game/currencies.js";
import { SNAPSHOT_ARTICLES, TOPIC_SIZES } from "./topicSizes.js";
import {
  EARLY_QUEST_COOLDOWN_MS,
  QUEST_DIFFICULTY_REWARD_MULTIPLIER,
  QUEST_DIFFICULTY_UNLOCK,
  QUEST_REWARD_BOOST,
  QUEST_TIME_LIMIT_MS,
  QUEST_COOLDOWN_MS,
} from "../../src/game/quests.js";
import {
  VITAL_ARTICLE_COSTS,
  VITAL_ARTICLE_COUNT,
  VITAL_ARTICLE_MULTIPLIER,
} from "../../src/game/vitalArticles.js";
import {
  ERAS,
  EVENT_CHANCE,
  GENESIS_SKILLS,
  SKILL_PRICE,
  SKILL_PRICE_BY_ERA,
  WISDOM_PAYOUT_BY_ERA,
  START_POPULATION,
  WISDOM_PER_YEAR,
  WIN_YEARS,
  yearsPerSecond,
} from "../../src/game/civilization.js";
import {
  BASE_SKILLS,
  GENESIS_UPGRADE_KINDS,
  GENESIS_UPGRADE_EFFECTS,
  nextGenesisUpgrade,
} from "../../src/game/genesisUpgrades.js";
import questData from "../../src/quests.json";

// The Reconstructions owned before the Geneses tab appears
// (GENESES_UNLOCK_RECONSTRUCTIONS in App.jsx, which lives in JSX, so it is
// repeated here).
const GENESES_UNLOCK_RECONSTRUCTIONS = 5;

// The Wisdom prices of each Geneses upgrade line (Training, Settlers, and
// Mastery, no longer sold), read from the
// game by buying each card in turn: the first GENESIS_UPGRADES_MODELLED of
// a line that never ends.
const GENESIS_UPGRADES_MODELLED = 300;
function genesisUpgradeCosts(kind) {
  const purchased = {};
  const costs = [];
  for (let n = 0; n < GENESIS_UPGRADES_MODELLED; n += 1) {
    const card = nextGenesisUpgrade(kind, purchased);
    if (!card) break;
    costs.push(card.cost);
    purchased[card.id] = true;
  }
  return costs;
}

// Recovers a geometric price's start and multiplier from the game's cost
// function, then checks the formula against the first `checks` prices.
function geometric(name, costOf, { checks = 25, far = 40 } = {}) {
  const start = costOf(1);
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

// The n-th Expand or Auto Thinker's price in the game.
const reasoningCards = (kind) => (n) => {
  const purchased = {};
  for (let i = 1; i < n; i += 1) purchased[`reasoning-${kind}-${i}`] = true;
  return nextReasoningCards(purchased)[kind].cost;
};

const levelCost = (n) => {
  // The n-th level bought takes the column from level n to n + 1.
  const purchased = {};
  for (let level = 2; level <= n; level += 1) purchased[`level-stem-${level}`] = true;
  return nextLevelCard(CURRENCIES.find((c) => c.id === "stem"), purchased).reasoning;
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

// The card Knowledge rewards must follow the curve the model plays by.
for (let index = 0; index < WISDOM_CARDS.length; index += 1) {
  if (WISDOM_CARDS[index].knowledge !== knowledgeReward(index)) {
    throw new Error(`journey rules: ${WISDOM_CARDS[index].skill}'s Knowledge reward is no longer knowledgeReward(${index})`);
  }
  if (index < EARLY_REASONING_COSTS.length) {
    if (WISDOM_CARDS[index].reasoning !== EARLY_REASONING_COSTS[index]) {
      throw new Error(`journey rules: ${WISDOM_CARDS[index].skill}'s Reasoning is no longer EARLY_REASONING_COSTS[${index}]`);
    }
    continue;
  }
  const reasoning = REASONING_FIRST_COST * REASONING_GROWTH ** index;
  if (Math.abs(WISDOM_CARDS[index].reasoning - reasoning) > reasoning * 0.05) {
    throw new Error(`journey rules: ${WISDOM_CARDS[index].skill}'s Reasoning is no longer REASONING_FIRST_COST × REASONING_GROWTH^${index}`);
  }
}

// The model plays the game as it is: Reconstructions grant Knowledge only,
// the Geneses tab grants Wisdom (a year for each year a civilization lasts)
// that buys its upgrades (Training, Settlers) and the Vital Articles
// (Epiphanies, each doubling Auto speed and Auto Thinkers' Reasoning),
// Expands multiply Reasoning Capacity, and Reasoning prices multiply. GAME_OVERRIDES turns it back into the game as it was
// before Geneses (Reconstructions granted Wisdom, +10% a Vital Article,
// prices that rose by fixed steps), from that game's constants, kept here
// since the game no longer has them.
// That game had 50 cards; today's fewer each stand for 50 / count of them.
const PRE_GENESES_CARDS = 50;
const PRE_GENESES_WISDOM = (index) => {
  const per = PRE_GENESES_CARDS / WISDOM_CARDS.length;
  return Math.max(1, Math.round(per * 4 * (1.3 ** (1 / 5)) ** (index * per)));
};
export const GAME_OVERRIDES = {
  "geneses.enabled": false,
  "epiphany.count": VITAL_ARTICLE_COUNT,
  cardWisdom: true,
  "epiphany.costs": [10, 13, 17, 22, 29, 37, 48, 63, 82, 110],
  "epiphany.yield": 1,
  "epiphany.speed": 1.1,
  "epiphany.reasoning": 1.1,
  "reasoning.expandMode": "add",
  "reasoning.startMax": 100,
  "reasoning.expandStep": 100,
  "reasoning.expand.mult": 1.5,
  "reasoning.thinker.mult": 1.6,
  "wisdomReasoning.mode": "linear",
  "wisdomReasoning.firsts": [],
  "reasoning.unlockCards": 0,
  "reasoning.thinkerRevealReasoning": 0,
  "wisdomReasoning.start": 50,
  "wisdomReasoning.step": 25,
  // Its cards ran from 3 (Fire) to about 99,000 (Machine Translation).
  "wisdomCurrency.mode": "curve",
  "wisdomCurrency.start": 3,
  "wisdomCurrency.mult": 1.237,
  "level.mode": "linear",
  "level.start": 60,
  "level.step": 40,
  levelMult: 1.9,
  "cardKnowledge.start": 300,
};

export function defaultRules() {
  return {
    currencies: CURRENCIES.map(({ id, name, color }) => ({ id, name, color })),
    // Articles in the snapshot: opened articles can never pass it, and a
    // crawl finds fewer new ones as it fills.
    totalArticles: 7_000_000,
    // 1: Autos open only articles nobody has opened yet, as the game does, so
    // every Auto article earns Knowledge until its category runs dry. 0: the
    // old rule, where an Auto could open an article another room had opened
    // (currency, but no Knowledge).
    autosOnlyNew: 1,
    // Articles in each category, scaled to totalArticles.
    topicSizes: Object.fromEntries(
      Object.entries(TOPIC_SIZES).map(([id, n]) => [
        id,
        Math.round((n * 7_000_000) / SNAPSHOT_ARTICLES),
      ]),
    ),
    secondsPerAutoArticle: SECONDS_PER_AUTO_ARTICLE,
    articlesPerCurrency: ARTICLES_PER_CURRENCY,
    // The first Autos have set prices (`firsts`); the rest follow the
    // geometric curve from the last set price on.
    auto: {
      firsts: FIRST_AUTO_COSTS.slice(0, -1),
      ...geometric("Auto", (n) => autoCard(n + FIRST_AUTO_COSTS.length - 1).cost),
      articleTrigger: autoCard(1).articleTrigger,
    },
    room: {
      ...geometric("Room", (n) => nextRoomCost(n), { checks: ROOM_LATE_FROM, far: ROOM_LATE_FROM }),
      // From this many rooms on, each next one costs ×lateMult (0: never).
      lateFrom: ROOM_LATE_FROM,
      lateMult: ROOM_LATE_MULTIPLIER,
      baseLimit: BASE_ROOM_AUTO_LIMIT,
      revealAutos: ROOMS_REVEAL_AUTOS,
    },
    roomCapacity: {
      ...geometric("Room Capacity", (n) => maxAutoCard(n).cost),
      // None to buy while the game hides Room Capacity.
      maxUpgrades: ROOM_CAPACITY_UPGRADES ? MAX_AUTO_UPGRADES : 0,
    },
    reasoning: {
      // Capacity: "multiply" (the game) startMax × expandMult^Expands, so
      // capacity keeps pace with card Reasoning prices that multiply (×1.45
      // an Expand: about one every two cards against their ×1.21); "add"
      // startMax + expandStep per Expand (the game before Geneses).
      startMax: REASONING_START_MAX,
      expandMode: "multiply",
      expandStep: 100,
      expandMult: REASONING_EXPAND_GROWTH,
      // The Expands' geometric price, in Knowledge: dear from the start
      // (600) so each is a goal, ×1.5 after. Much steeper walls the last
      // cards: Knowledge grows only so fast.
      expand: geometric("Expand", reasoningCards("expand")),
      // Seconds after an Expand before the next one is offered (wall-clock
      // time in the game, so the model counts closed time too).
      expandCooldown: EXPAND_COOLDOWN_MS / 1000,
      // Reasoning per second per Auto Thinker, before the Epiphanies'
      // boost; and the Auto Thinkers' geometric price, in Knowledge.
      thinkerRate: THINKER_RATE,
      // ×1.6: a few early ones stay in reach; Epiphanies double each rate.
      thinker: geometric("Auto Thinker", reasoningCards("thinker")),
      // The upgrades are offered from this share of their price in Knowledge.
      revealShare: REASONING_REVEAL_SHARE,
      // Reasoning per press of Think (not boosted by Vital Articles).
      thinkAmount: THINK_AMOUNT,
      // Reasoning (and Think, Auto Thinkers, Expands and levels) appears once
      // this many Reconstructions are bought.
      unlockCards: REASONING_FREE_CARDS,
      // The Auto Thinker is offered once the player first holds this much
      // Reasoning.
      thinkerRevealReasoning: THINKER_REVEAL_REASONING,
      // The first Expand is offered once the player first holds this much
      // Reasoning; the rest by revealShare and expandCooldown.
      firstExpandRevealReasoning: FIRST_EXPAND_REVEAL_REASONING,
      // Presses of Think a second while the player is pressing it (levers:
      // the game does not set them). An active player does not spend all of
      // its time on the button: clickShare is the share of active time it
      // presses Think, and only while Reasoning is what it waits on (below
      // capacity and below what clickUntil names): "card" (the next Wisdom
      // card's Reasoning, or the whole capacity when that card does not fit
      // under it yet) or "cap" (always up to capacity).
      clicksPerSecond: 2,
      clickShare: 0.25,
      clickUntil: "card",
    },
    // Each column's levels cost Reasoning: "geometric" (the game) start ×
    // mult^levels bought, so Epiphanies' Reasoning doesn't buy levels without
    // end; "linear" start + step × levels bought (before Geneses).
    level: { mode: "geometric", step: 40, ...geometric("Category level", levelCost) },
    // "multiply" (the game): a column at level L earns levelMult^(L-1),
    // rounded and at least L, per hundred articles; "add": L (a lever).
    levelMode: "multiply",
    levelMult: LEVEL_OUTPUT_GROWTH,
    wisdomCards: WISDOM_CARDS.map((card) => ({
      id: card.id,
      skill: card.skill,
      cost: { ...card.cost },
      reasoning: card.reasoning,
      // Granted only with cardWisdom (the game before Geneses).
      wisdom: PRE_GENESES_WISDOM(WISDOM_CARDS.indexOf(card)),
    })),
    // Scales every Wisdom card's Wisdom reward (a lever; rounded, at least 1).
    wisdomRewardScale: 1,
    // Whether Wisdom cards (Reconstructions) grant their Wisdom: the game
    // before Geneses; proposed, only civilizations grant Wisdom.
    cardWisdom: false,
    // The Knowledge each Wisdom card also grants: start × mult^(card − 1),
    // two significant figures (the game's knowledgeReward; 0 turns it off).
    cardKnowledge: { start: KNOWLEDGE_REWARD_START, mult: KNOWLEDGE_REWARD_GROWTH },
    // Scales every Wisdom card's currency and Reasoning price (levers).
    wisdomCurrencyScale: 1,
    wisdomReasoningScale: 1,
    // The cards' currency prices: "game" uses each card's own prices;
    // "curve" keeps each card's mix of currencies but sets its total to
    // start × mult^(card − 1) (the game's cards were made from the curve
    // 10 × 1.35^(card − 1), steep as Epiphanies multiply currency income).
    wisdomCurrency: { mode: "game", start: 10, mult: 1.35 },
    // The cards' Reasoning prices: "geometric" (the game) start ×
    // mult^(card − 1), two significant figures, so Epiphanies' doubled
    // Reasoning never makes them trivial; "linear" start + step × (card − 1)
    // (before Geneses). The first cards' prices are set (`firsts`: none for
    // the first two, then a ramp up to the curve), in either mode.
    wisdomReasoning: {
      mode: "geometric",
      firsts: [...EARLY_REASONING_COSTS],
      start: REASONING_FIRST_COST,
      step: 25,
      mult: REASONING_GROWTH,
    },
    // Epiphanies (the Vital Articles of the game), bought in Wisdom. Each
    // multiplies what an article yields (Knowledge and category currency)
    // by `yield`, how fast Autos open articles by `speed`, and Auto
    // Thinkers' Reasoning by `reasoning` (not Think, nor the capacity).
    // The game: speed and Reasoning ×1.5, yield ×1 (once a category runs
    // out, its rooms stop earning; the late game is about Knowledge), prices
    // from 390 to 35,000 (81,890 in all), shared with the Geneses upgrades,
    // steepest last so the last Epiphany is a long-term goal. count 0 plays the
    // game without them.
    epiphany: {
      count: VITAL_ARTICLE_COUNT,
      costs: [...VITAL_ARTICLE_COSTS],
      yield: 1,
      speed: VITAL_ARTICLE_MULTIPLIER,
      reasoning: VITAL_ARTICLE_MULTIPLIER,
    },
    // The Geneses tab, played by the game's own civilization rules
    // (src/game/civilization.js, handed in as deps): skills given out, eras
    // with Gifts, Reconstruction events (Yes only for an owned card) and
    // catastrophes, answered by ./genesisPolicy.js. A civilization pays
    // wisdomPerYear for each year it lasts; Wisdom buys the upgrades.
    geneses: {
      enabled: true,
      // Reconstructions bought before it opens.
      unlockCards: GENESES_UNLOCK_RECONSTRUCTIONS,
      skills: GENESIS_SKILLS.map(({ id, currency }) => ({ id, currency })),
      // What each skill costs of its currency: skillPrice ×
      // skillPriceByEra[the furthest era reached]; and what each year pays,
      // wisdomPerYear × wisdomPayoutByEra[the same].
      skillPrice: SKILL_PRICE,
      skillPriceByEra: [...SKILL_PRICE_BY_ERA],
      wisdomPayoutByEra: [...WISDOM_PAYOUT_BY_ERA],
      winYears: WIN_YEARS,
      wisdomPerYear: WISDOM_PER_YEAR,
      // The share of each era's Reconstructions whose events happen; and
      // how often catastrophes strike (1: the game's two an era).
      eventChance: EVENT_CHANCE,
      catastropheRate: 1,
      // Skills and Population a civilization starts with before any upgrade,
      // and what one card of each upgrade line adds to them.
      baseSkills: BASE_SKILLS,
      basePopulation: START_POPULATION,
      upgradeEffects: structuredClone(GENESIS_UPGRADE_EFFECTS),
      // Years a second in each era: time runs by itself.
      eraSpeeds: ERAS.map((_, era) => yearsPerSecond(era)),
      // Wisdom prices of each upgrade line, in order, and the lines on sale
      // (e.g. `geneses.sold=["mastery"]` plays the game as it was with
      // Mastery alone). Each line's prices are multiplied by its
      // upgradeCostScale.
      upgrades: Object.fromEntries(Object.keys(GENESIS_UPGRADE_EFFECTS).map((kind) => [kind, genesisUpgradeCosts(kind)])),
      sold: [...GENESIS_UPGRADE_KINDS],
      upgradeCostScale: Object.fromEntries(Object.keys(GENESIS_UPGRADE_EFFECTS).map((kind) => [kind, 1])),
      // Which line the player buys next: "cheapest", or "needed" (the
      // cheapest that would help: no more skills while the last
      // civilization left some of its budget unspent).
      upgradePolicy: "cheapest",
      // Seconds of play between civilizations (reading the result, pressing
      // Next, setting skills) on top of waiting for a check-in.
      civOverhead: 10,
    },
    quests: {
      // An intro quest with timed: false never lapses.
      intro: questData.intro.map(({ id, reward, timed = true }) => ({ id, reward, timed })),
      // Random quests by difficulty: a harder one joins the draw once this
      // many articles are opened, and multiplies its reward.
      random: questData.random.map(({ id, difficulty = 1 }) => ({ id, difficulty })),
      unlock: { ...QUEST_DIFFICULTY_UNLOCK },
      rewardMultiplier: { ...QUEST_DIFFICULTY_REWARD_MULTIPLIER },
      // Every quest's reward, intro or random, is multiplied by this.
      rewardBoost: QUEST_REWARD_BOOST,
      timeLimit: QUEST_TIME_LIMIT_MS / 1000,
      // The Start Quest cooldown, assuming the player presses it at once.
      minDelay: QUEST_COOLDOWN_MS / 1000,
      maxDelay: QUEST_COOLDOWN_MS / 1000,
      earlyDelay: EARLY_QUEST_COOLDOWN_MS / 1000,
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
    if (typeof target[last] === "number" && typeof value !== "number") {
      throw new Error(`journey rules: ${path} takes a number, not ${JSON.stringify(value)}`);
    }
    target[last] = value;
  }
  return copy;
}
