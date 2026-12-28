// The shape of a player's save and its conversions.
//
// A save exists in three forms:
//   state    the live object the game mutates (bitsets as Bitset instances)
//   record   what IndexedDB stores (bitsets as Uint8Array, everything else
//            structured-cloneable)
//   export   a JSON document for backup and transfer (bitsets as base64)
//
// SAVE_VERSION describes the record. It is independent of the link graph's
// schema version: the graph format can change without touching saves, and a
// save keeps naming the exact snapshot it was started on.

import { validateManifest } from "../wikiGraph/client.js";
import { Bitset, SparseBitset } from "./bitset.js";
import {
  CURRENCIES,
  emptyCurrencies,
  roundCurrency,
} from "../game/currencies.js";
import {
  applyCategoryAutos,
  createAutoRoom,
  legacyMaxAutoUpgrades,
  normalizeAutoRooms,
} from "../game/autoRooms.js";
import { reasoningMax } from "../game/reasoning.js";
import { isValidTopicCounts } from "../game/topicCounts.js";
import { isIdealRoles, rollIdealRoles } from "../game/lifespan.js";
import {
  CIVILIZATION_NAME_LENGTH,
  LEGACY_SKILL_IDS,
  emptySkills,
} from "../game/civilization.js";

export const SAVE_VERSION = 2;

// A Start Quest / Start Event cooldown: { readyAt, ms }, or null.
export function decodeCooldown(value) {
  if (
    !isPlainObject(value) ||
    !Number.isFinite(value.readyAt) ||
    !Number.isFinite(value.ms) ||
    value.ms < 0
  ) {
    return null;
  }
  return { readyAt: value.readyAt, ms: value.ms };
}
export const EXPORT_FORMAT = "clickipedia-save";

export const HISTORY_LIMIT = 100;
export const MANUAL_HISTORY_LIMIT = 50;
export const PRIORITY_LIMIT = 256;
export const NO_SOURCE = -1;

// `code` is one of:
//   invalid      the data is not a usable save
//   unsupported  the save was written by a newer version of the game
//   unavailable  this browser cannot store saves
export class SaveError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "SaveError";
    this.code = code;
  }
}

function invalid(message) {
  return new SaveError("invalid", `This save cannot be used: ${message}.`);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isOrdinal(value, articleCount) {
  return Number.isInteger(value) && value >= 0 && value < articleCount;
}

function idleBot() {
  return { source: NO_SOURCE, cursor: 0 };
}

export function createRoomState({
  id,
  label,
  root,
  articleCount,
  topicIndex = null,
}) {
  const visited = new SparseBitset(articleCount);
  visited.add(root.ordinal);
  return {
    id,
    label,
    topicIndex,
    root: { ordinal: root.ordinal, title: root.title },
    visited,
    expanded: new SparseBitset(articleCount),
    automation: {
      bots: [idleBot()],
      scanCursor: 0,
      priority: [],
      credit: 0,
    },
    knowledge: 0,
    topicOpenedCount: 1,
    currencyProgress: 0,
    autos: 0,
    purchasedItems: {},
    history: [],
    historyDroppedCount: 0,
    hasAutoActivity: false,
    showAutos: true,
    nextSeq: 1,
    spawnCount: 0,
    blocked: false,
    newlyUnlocked: false,
    lastOpenedTitle: null,
  };
}

function attachGeneralAliases(state) {
  const general = state.rooms.general;
  state.visited = general.visited;
  state.expanded = general.expanded;
  state.automation = general.automation;
  for (const field of ["purchasedItems", "history", "nextSeq", "spawnCount"]) {
    Object.defineProperty(state.game, field, {
      enumerable: true,
      configurable: true,
      get: () => general[field],
      set: (value) => {
        general[field] = value;
      },
    });
  }
  return state;
}

// A new game on the given snapshot: only the start article is open.
export function createSave({
  manifest,
  manifestSha256,
  now = Date.now(),
  random = Math.random,
}) {
  validateManifest(manifest);
  const articleCount = manifest.counts.articles;
  const globalVisited = new Bitset(articleCount);
  globalVisited.add(manifest.startArticle.ordinal);
  const general = createRoomState({
    id: "general",
    label: "General",
    root: manifest.startArticle,
    articleCount,
  });
  return attachGeneralAliases({
    saveVersion: SAVE_VERSION,
    createdAt: now,
    savedAt: now,
    snapshotId: manifest.snapshotId,
    manifestSha256,
    manifest,
    globalVisited,
    rooms: { general },
    game: {
      articles: 0,
      knowledge: 0,
      wisdom: 0,
      reasoning: 0,
      currencies: emptyCurrencies(),
      autos: 0,
      quests: {},
      understoodVitalArticles: {},
      viewedVitalArticleSequences: {},
      doorHintPurchased: false,
      hasLeftGeneralRoom: false,
      hasOpenedVitalArticles: false,
      // Whether the Epiphanies tab has opened (see App.jsx).
      epiphaniesUnlocked: false,
      // Whether the Reconstructions tab has been opened; Reasoning is
      // hidden until it has.
      hasOpenedReconstructions: false,
      hasEarnedWisdom: false,
      doorUnlocked: false,
      // Articles of each category opened anywhere (see topicCounts.js);
      // null until counted.
      topicCounts: null,
      // Whether Auto Thinker has been offered, the highest Expand offered,
      // and when the last Expand was bought (see App.jsx and reasoning.js).
      reasoningThinkerRevealed: false,
      reasoningExpandRevealed: 0,
      reasoningExpandBoughtAt: null,
      // The cooldowns on Start Quest and Start Event: when each is ready
      // (Date.now()) and how long the whole cooldown is, or null. Saved so a
      // reload doesn't skip them.
      questCooldown: null,
      eventCooldown: null,
      // How many civilizations have been started on the Geneses tab.
      genesisCount: 0,
      // One entry per civilization, oldest first: its number, how many
      // years it lasted, one harvest letter a year (see geneses.js), and
      // `won: true` if it reached WIN_YEARS.
      genesisHistory: [],
      // The most years any civilization has lasted.
      genesisRecord: 0,
      // The years of the civilization playing out, paid for and not yet
      // given its Wisdom (null when none is): one cut short by a reload is
      // given it on the next load.
      genesisPending: null,
      // How many of each role makes the longest-lived civilization, rolled
      // once a game (see rollIdealRoles).
      genesisIdeal: rollIdealRoles(random),
      // The skills the last civilization was given, offered again for the
      // next (count per skill id; see civilization.js).
      genesisSkills: emptySkills(),
      lastRoomId: "general",
      lastView: "articles",
      showAutos: true,
      categoryHistory: [],
      autoRooms: [createAutoRoom(1)],
    },
  });
}

// The Geneses history kept in a save, oldest first.
export const GENESIS_HISTORY_LIMIT = 100;

// The last civilization's skills: a whole count of at least 0 per skill.
function decodeGenesisSkills(value) {
  const skills = emptySkills();
  if (!isPlainObject(value)) return skills;
  // Skills an older save keeps under their old ids (see LEGACY_SKILL_IDS).
  const read = { ...value };
  for (const [old, id] of Object.entries(LEGACY_SKILL_IDS)) {
    if (!(id in read) && old in read) read[id] = read[old];
  }
  for (const id of Object.keys(skills)) {
    if (Number.isInteger(read[id]) && read[id] > 0) skills[id] = read[id];
  }
  return skills;
}

function decodeGenesisHistory(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry) =>
        isPlainObject(entry) &&
        Number.isInteger(entry.number) &&
        Number.isInteger(entry.years) &&
        typeof entry.harvests === "string" &&
        /^[gjp]*$/.test(entry.harvests),
    )
    .map(({ number, years, harvests, won, name }) => ({
      number,
      // A name the player gave it, if any.
      ...(typeof name === "string" && name.trim()
        ? { name: name.trim().slice(0, CIVILIZATION_NAME_LENGTH) }
        : {}),
      years,
      harvests,
      ...(won === true ? { won: true } : {}),
    }))
    .slice(-GENESIS_HISTORY_LIMIT);
}

export function encodeSave(state, now = Date.now()) {
  const rooms = Object.fromEntries(
    Object.entries(state.rooms).map(([id, room]) => [
      id,
      {
        id: room.id,
        label: room.label,
        topicIndex: room.topicIndex,
        root: { ...room.root },
        visitedCount: room.visited.count,
        visited: room.visited.toChunks(),
        expanded: room.expanded.toChunks(),
        automation: {
          bots: room.automation.bots.map(({ source, cursor }) => ({ source, cursor })),
          scanCursor: room.automation.scanCursor,
          priority: [...room.automation.priority],
          credit: room.automation.credit,
        },
        knowledge: room.knowledge,
        topicOpenedCount: room.topicOpenedCount,
        currencyProgress: room.currencyProgress ?? 0,
        autos: room.autos,
        purchasedItems: { ...room.purchasedItems },
        history: room.history.map((entry) => ({
          ...entry,
          ...(entry.unlockedTopic
            ? { unlockedTopic: { ...entry.unlockedTopic } }
            : {}),
          ...(entry.unlockedTopics
            ? {
                unlockedTopics: entry.unlockedTopics.map((topic) => ({
                  ...topic,
                })),
              }
            : {}),
        })),
        historyDroppedCount: room.historyDroppedCount,
        hasAutoActivity: room.hasAutoActivity,
        showAutos: room.showAutos !== false,
        nextSeq: room.nextSeq,
        spawnCount: room.spawnCount,
        blocked: room.blocked,
        newlyUnlocked: room.newlyUnlocked,
        ...(room.lastOpenedTitle ? { lastOpenedTitle: room.lastOpenedTitle } : {}),
      },
    ]),
  );
  return {
    saveVersion: SAVE_VERSION,
    createdAt: state.createdAt,
    savedAt: now,
    snapshotId: state.snapshotId,
    manifestSha256: state.manifestSha256,
    manifest: state.manifest,
    articleCount: state.globalVisited.size,
    visitedCount: state.globalVisited.count,
    globalVisited: state.globalVisited.toBytes(),
    rooms,
    game: {
      articles: state.game.articles,
      knowledge: state.game.knowledge,
      wisdom: state.game.wisdom,
      reasoning: state.game.reasoning,
      currencies: { ...state.game.currencies },
      autos: state.game.autos,
      quests: state.game.quests,
      understoodVitalArticles: {
        ...state.game.understoodVitalArticles,
      },
      viewedVitalArticleSequences: {
        ...state.game.viewedVitalArticleSequences,
      },
      doorHintPurchased: state.game.doorHintPurchased === true,
      hasLeftGeneralRoom: state.game.hasLeftGeneralRoom === true,
      hasOpenedVitalArticles: state.game.hasOpenedVitalArticles === true,
      epiphaniesUnlocked: state.game.epiphaniesUnlocked === true,
      hasOpenedReconstructions: state.game.hasOpenedReconstructions === true,
      hasEarnedWisdom: state.game.hasEarnedWisdom === true,
      doorUnlocked: state.game.doorUnlocked === true,
      topicCounts: state.game.topicCounts
        ? { key: state.game.topicCounts.key, counts: [...state.game.topicCounts.counts] }
        : null,
      reasoningThinkerRevealed: state.game.reasoningThinkerRevealed === true,
      reasoningExpandRevealed: state.game.reasoningExpandRevealed,
      reasoningExpandBoughtAt: state.game.reasoningExpandBoughtAt,
      questCooldown: decodeCooldown(state.game.questCooldown),
      eventCooldown: decodeCooldown(state.game.eventCooldown),
      genesisCount: state.game.genesisCount ?? 0,
      genesisHistory: (state.game.genesisHistory ?? []).map((entry) => ({
        ...entry,
      })),
      genesisRecord: state.game.genesisRecord ?? 0,
      genesisPending: state.game.genesisPending
        ? { years: state.game.genesisPending.years }
        : null,
      genesisIdeal: { ...state.game.genesisIdeal },
      genesisSkills: { ...(state.game.genesisSkills ?? emptySkills()) },
      lastRoomId:
        typeof state.game.lastRoomId === "string"
          ? state.game.lastRoomId
          : "general",
      lastView: state.game.lastView === "topics" ? "topics" : "articles",
      showAutos: state.game.showAutos !== false,
      categoryHistory: (state.game.categoryHistory ?? []).map((entry) => ({
        ...entry,
      })),
      autoRooms: (state.game.autoRooms ?? []).map((room) => ({
        ...room,
        ...(room.choices
          ? { choices: room.choices.map((choice) => ({ ...choice })) }
          : {}),
      })),
    },
  };
}

function decodeHistory(value, articleCount) {
  if (!Array.isArray(value)) {
    throw invalid("its history is missing");
  }
  const history = [];
  let lastSeq = 0;
  for (const entry of value) {
    if (!isPlainObject(entry) || !Number.isInteger(entry.seq) || entry.seq <= lastSeq) {
      throw invalid("its history is out of order");
    }
    lastSeq = entry.seq;
    if (entry.kind === "quest" || entry.kind === "door") {
      history.push({
        seq: entry.seq,
        kind: entry.kind,
        ...(typeof entry.title === "string" && entry.title !== ""
          ? { title: entry.title }
          : {}),
        ...(Number.isInteger(entry.articleSeq) && entry.articleSeq >= 0
          ? { articleSeq: entry.articleSeq }
          : {}),
      });
    } else if (
      entry.kind === "reopen" &&
      Number.isInteger(entry.articleSeq) &&
      entry.articleSeq >= 0 &&
      isOrdinal(entry.ordinal, articleCount) &&
      typeof entry.title === "string" &&
      entry.title !== ""
    ) {
      history.push({
        seq: entry.seq,
        kind: "reopen",
        articleSeq: entry.articleSeq,
        ordinal: entry.ordinal,
        title: entry.title,
      });
    } else if (
      entry.kind === "article" &&
      isOrdinal(entry.ordinal, articleCount) &&
      typeof entry.title === "string" &&
      entry.title !== ""
    ) {
      const unlockedTopic =
        isPlainObject(entry.unlockedTopic) &&
        typeof entry.unlockedTopic.id === "string" &&
        typeof entry.unlockedTopic.label === "string" &&
        entry.unlockedTopic.label !== ""
          ? {
              id: entry.unlockedTopic.id,
              label: entry.unlockedTopic.label,
            }
          : null;
      const hasUnlockedTopics = Array.isArray(entry.unlockedTopics);
      const unlockedTopics = hasUnlockedTopics
        ? entry.unlockedTopics
            .filter(
              (topic) =>
                isPlainObject(topic) &&
                typeof topic.id === "string" &&
                typeof topic.label === "string" &&
                topic.label !== "",
            )
            .map((topic) => ({ id: topic.id, label: topic.label }))
        : [];
      history.push({
        seq: entry.seq,
        kind: "article",
        ordinal: entry.ordinal,
        title: entry.title,
        spawn: Number.isInteger(entry.spawn) && entry.spawn > 0 ? entry.spawn : 1,
        ...(entry.source === "auto" ? { source: "auto" } : {}),
        ...(entry.alreadyOpened === true ? { alreadyOpened: true } : {}),
        ...(entry.unblockedAutos === true ? { unblockedAutos: true } : {}),
        ...(hasUnlockedTopics && unlockedTopics.length > 0
          ? { unlockedTopics }
          : unlockedTopic
            ? { unlockedTopic }
            : {}),
      });
    } else {
      throw invalid("its history has an unreadable entry");
    }
  }
  const protectedManual = new Set(
    history
      .filter((entry) => entry.source !== "auto")
      .slice(-MANUAL_HISTORY_LIMIT)
      .map((entry) => entry.seq),
  );
  for (const entry of history) {
    if (
      (entry.kind === "quest" ||
        entry.kind === "door" ||
        entry.kind === "reopen") &&
      protectedManual.has(entry.seq) &&
      Number.isInteger(entry.articleSeq)
    ) {
      protectedManual.add(entry.articleSeq);
    }
  }
  let dropped = 0;
  let bounded = history.filter((entry) => {
    if (entry.source !== "auto" && !protectedManual.has(entry.seq)) {
      dropped += 1;
      return false;
    }
    return true;
  });
  if (bounded.length > HISTORY_LIMIT) {
    const excess = bounded.length - HISTORY_LIMIT;
    let capacityDropped = 0;
    bounded = bounded.filter((entry) => {
      if (
        capacityDropped < excess &&
        !protectedManual.has(entry.seq)
      ) {
        capacityDropped += 1;
        return false;
      }
      return true;
    });
    dropped += capacityDropped;
  }
  return { history: bounded, dropped };
}

function decodeGame(value, rooms, legacyShowAutos = true) {
  if (!isPlainObject(value)) {
    throw invalid("its game progress is missing");
  }
  if (!Number.isFinite(value.knowledge)) {
    throw invalid("its knowledge is not a number");
  }
  if (!isPlainObject(value.quests)) {
    throw invalid("its quests are missing");
  }
  const legacyAutos = Object.values(rooms).reduce(
    (total, room) => total + room.autos,
    0,
  );
  const autos =
    Number.isInteger(value.autos) && value.autos >= 0
      ? value.autos
      : legacyAutos;
  return {
    articles:
      Number.isInteger(value.articles) && value.articles >= 0
        ? value.articles
        : 0,
    knowledge: value.knowledge,
    wisdom:
      Number.isFinite(value.wisdom) && value.wisdom >= 0 ? value.wisdom : 0,
    // Saves from when it was called Effort (or, before that, Inspiration)
    // keep that amount, cut down to the capacity once purchasedItems are
    // read (see decodeRecord). Its maximum and rate follow from the
    // upgrades in purchasedItems, so are not saved.
    reasoning: [value.reasoning, value.effort, value.inspiration].find(
      (amount) => Number.isFinite(amount) && amount >= 0,
    ) ?? 0,
    currencies: Object.fromEntries(
      CURRENCIES.map(({ id }) => {
        const amount = isPlainObject(value.currencies)
          ? value.currencies[id]
          : undefined;
        return [
          id,
          Number.isFinite(amount) && amount >= 0 ? roundCurrency(amount) : 0,
        ];
      }),
    ),
    autos,
    quests: value.quests,
    understoodVitalArticles: isPlainObject(value.understoodVitalArticles)
      ? Object.fromEntries(
          Object.entries(value.understoodVitalArticles).filter(
            ([label, understood]) =>
              label.length > 0 && understood === true,
          ),
        )
      : {},
    viewedVitalArticleSequences: isPlainObject(value.viewedVitalArticleSequences)
      ? Object.fromEntries(
          Object.entries(value.viewedVitalArticleSequences).filter(
            ([label, viewed]) => label.length > 0 && viewed === true,
          ),
        )
      : {},
    doorHintPurchased: value.doorHintPurchased === true,
    hasLeftGeneralRoom: value.hasLeftGeneralRoom === true,
    // Saves from before this flag count anyone who understood a Vital
    // Article as having opened the page.
    hasOpenedVitalArticles:
      value.hasOpenedVitalArticles === true ||
      (isPlainObject(value.understoodVitalArticles) &&
        Object.values(value.understoodVitalArticles).some(
          (understood) => understood === true,
        )),
    // Saves from before this flag count anyone who understood a Vital
    // Article; the rest unlock it as soon as they can afford one.
    epiphaniesUnlocked:
      value.epiphaniesUnlocked === true ||
      (isPlainObject(value.understoodVitalArticles) &&
        Object.values(value.understoodVitalArticles).some(
          (understood) => understood === true,
        )),
    hasOpenedReconstructions: value.hasOpenedReconstructions === true,
    // Saves from before this flag count anyone holding Wisdom, or who
    // understood a Vital Article (which costs Wisdom), as having earned it.
    hasEarnedWisdom:
      value.hasEarnedWisdom === true ||
      (Number.isFinite(value.wisdom) && value.wisdom > 0) ||
      (isPlainObject(value.understoodVitalArticles) &&
        Object.values(value.understoodVitalArticles).some(
          (understood) => understood === true,
        )),
    doorUnlocked:
      value.doorUnlocked === true || value.hasLeftGeneralRoom === true,
    topicCounts: isValidTopicCounts(value.topicCounts)
      ? { key: value.topicCounts.key, counts: [...value.topicCounts.counts] }
      : null,
    reasoningThinkerRevealed: value.reasoningThinkerRevealed === true,
    reasoningExpandRevealed:
      Number.isInteger(value.reasoningExpandRevealed) &&
      value.reasoningExpandRevealed >= 0
        ? value.reasoningExpandRevealed
        : 0,
    reasoningExpandBoughtAt: Number.isFinite(value.reasoningExpandBoughtAt)
      ? value.reasoningExpandBoughtAt
      : null,
    questCooldown: decodeCooldown(value.questCooldown),
    eventCooldown: decodeCooldown(value.eventCooldown),
    genesisCount:
      Number.isInteger(value.genesisCount) && value.genesisCount >= 0
        ? value.genesisCount
        : 0,
    genesisHistory: decodeGenesisHistory(value.genesisHistory),
    // Saves from before the record existed take the longest civilization
    // they remember.
    genesisRecord:
      Number.isInteger(value.genesisRecord) && value.genesisRecord >= 0
        ? value.genesisRecord
        : Math.max(
            0,
            ...decodeGenesisHistory(value.genesisHistory).map(({ years }) => years),
          ),
    // Geneses tickets are gone: an old save's are dropped.
    genesisPending:
      isPlainObject(value.genesisPending) &&
      Number.isInteger(value.genesisPending.years) &&
      value.genesisPending.years >= 0
        ? { years: value.genesisPending.years }
        : null,
    // Saves from before the ideal existed get one rolled now.
    genesisIdeal: isIdealRoles(value.genesisIdeal)
      ? { ...value.genesisIdeal }
      : rollIdealRoles(),
    genesisSkills: decodeGenesisSkills(value.genesisSkills),
    lastRoomId:
      typeof value.lastRoomId === "string" ? value.lastRoomId : "general",
    lastView: value.lastView === "topics" ? "topics" : "articles",
    showAutos:
      typeof value.showAutos === "boolean"
        ? value.showAutos
        : legacyShowAutos,
    categoryHistory: decodeCategoryHistory(value.categoryHistory),
    autoRooms: value.autoRooms,
  };
}

const CATEGORY_HISTORY_KINDS = new Set([
  "enter",
  "leave",
  "unlock",
  "capacity",
  "learn",
  "level",
  "understand",
]);

function decodeCategoryHistory(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry) =>
        isPlainObject(entry) &&
        Number.isInteger(entry.seq) &&
        CATEGORY_HISTORY_KINDS.has(entry.kind) &&
        typeof entry.roomId === "string" &&
        typeof entry.label === "string" &&
        entry.label !== "",
    )
    .map(({ seq, kind, roomId, label }) => ({ seq, kind, roomId, label }));
}

// Automation state only says where the crawl resumes, so anything that does
// not fit the bitsets is dropped rather than treated as fatal: the crawler
// can always rebuild its position from `visited` and `expanded`.
function decodeAutomation(value, visited, expanded) {
  const source = isPlainObject(value) ? value : {};
  const size = visited.size;
  const pending = (ordinal) =>
    isOrdinal(ordinal, size) && visited.has(ordinal) && !expanded.has(ordinal);

  const bots = (Array.isArray(source.bots) ? source.bots : []).slice(0, 1).map((bot) =>
    isPlainObject(bot) && pending(bot.source) && Number.isInteger(bot.cursor) && bot.cursor >= 0
      ? { source: bot.source, cursor: bot.cursor }
      : idleBot(),
  );
  if (bots.length === 0) {
    bots.push(idleBot());
  }

  return {
    bots,
    scanCursor: isOrdinal(source.scanCursor, size) ? source.scanCursor : 0,
    priority: (Array.isArray(source.priority) ? source.priority : [])
      .filter(pending)
      .slice(-PRIORITY_LIMIT),
    credit: Number.isFinite(source.credit) && source.credit > 0 ? source.credit : 0,
  };
}

function decodeRoom(value, articleCount) {
  if (
    !isPlainObject(value) ||
    typeof value.id !== "string" ||
    typeof value.label !== "string" ||
    !isPlainObject(value.root) ||
    !isOrdinal(value.root.ordinal, articleCount) ||
    typeof value.root.title !== "string"
  ) {
    throw invalid("one of its rooms is unreadable");
  }
  let visited;
  let expanded;
  try {
    visited = SparseBitset.fromChunks(articleCount, value.visited);
    expanded = SparseBitset.fromChunks(articleCount, value.expanded);
  } catch (cause) {
    throw new SaveError("invalid", `This save cannot be used: ${cause.message}.`, { cause });
  }
  visited.add(value.root.ordinal);
  expanded.intersectWith(visited);
  const decodedHistory = decodeHistory(value.history, articleCount);
  const { history } = decodedHistory;
  const lastSeq = history.length > 0 ? history[history.length - 1].seq : 0;
  return {
    id: value.id,
    label: value.label,
    topicIndex:
      value.topicIndex === null ||
      (Number.isInteger(value.topicIndex) && value.topicIndex >= 0 && value.topicIndex < 64)
        ? value.topicIndex
        : null,
    root: { ordinal: value.root.ordinal, title: value.root.title },
    visited,
    expanded,
    automation: decodeAutomation(value.automation, visited, expanded),
    knowledge: Number.isFinite(value.knowledge) && value.knowledge >= 0 ? value.knowledge : 0,
    topicOpenedCount:
      Number.isInteger(value.topicOpenedCount) && value.topicOpenedCount >= 1
        ? value.topicOpenedCount
        : 1,
    currencyProgress:
      Number.isInteger(value.currencyProgress) && value.currencyProgress >= 0
        ? value.currencyProgress
        : 0,
    autos: Number.isInteger(value.autos) && value.autos >= 0 ? value.autos : 0,
    purchasedItems: isPlainObject(value.purchasedItems) ? value.purchasedItems : {},
    history,
    historyDroppedCount:
      Number.isInteger(value.historyDroppedCount) && value.historyDroppedCount >= 0
        ? value.historyDroppedCount + decodedHistory.dropped
        : decodedHistory.dropped,
    hasAutoActivity:
      value.hasAutoActivity === true ||
      history.some((entry) => entry.source === "auto"),
    showAutos: value.showAutos !== false,
    nextSeq: Math.max(Number.isInteger(value.nextSeq) ? value.nextSeq : 1, lastSeq + 1),
    spawnCount:
      Number.isInteger(value.spawnCount) && value.spawnCount >= 0 ? value.spawnCount : 0,
    blocked: value.blocked === true,
    newlyUnlocked: value.newlyUnlocked === true,
    lastOpenedTitle:
      typeof value.lastOpenedTitle === "string" && value.lastOpenedTitle !== ""
        ? value.lastOpenedTitle
        : null,
  };
}

export function decodeSave(record) {
  if (!isPlainObject(record)) {
    throw invalid("it is not a save record");
  }
  if (!Number.isInteger(record.saveVersion) || record.saveVersion < SAVE_VERSION) {
    throw invalid("it has no version");
  }
  if (record.saveVersion > SAVE_VERSION) {
    throw new SaveError(
      "unsupported",
      "This save was made by a newer version of Clickipedia. Reload the page to update the game.",
    );
  }

  let manifest;
  try {
    manifest = validateManifest(record.manifest);
  } catch (cause) {
    throw new SaveError("invalid", `This save cannot be used: ${cause.message}`, { cause });
  }
  if (record.snapshotId !== manifest.snapshotId) {
    throw invalid("it names a different snapshot than its manifest");
  }
  const articleCount = manifest.counts.articles;
  if (record.articleCount !== articleCount) {
    throw invalid("its article count does not match its snapshot");
  }

  let globalVisited;
  try {
    globalVisited = Bitset.fromBytes(articleCount, record.globalVisited);
  } catch (cause) {
    throw new SaveError("invalid", `This save cannot be used: ${cause.message}.`, { cause });
  }
  // The start article is open in every game, and only opened articles can
  // have had their links followed.
  globalVisited.add(manifest.startArticle.ordinal);
  if (!isPlainObject(record.rooms)) {
    throw invalid("its rooms are missing");
  }
  const rooms = Object.fromEntries(
    Object.entries(record.rooms).map(([id, room]) => {
      const decoded = decodeRoom(room, articleCount);
      if (decoded.id !== id) {
        throw invalid("a room has the wrong identifier");
      }
      return [id, decoded];
    }),
  );
  if (!rooms.general) {
    throw invalid("its General room is missing");
  }
  const isLegacyGlobalAutos = !Number.isInteger(record.game?.autos);
  const game = decodeGame(record.game, rooms, rooms.general.showAutos);
  if (isLegacyGlobalAutos) {
    for (let number = 1; number <= game.autos; number += 1) {
      rooms.general.purchasedItems[`auto-opener-${number}`] = true;
    }
  }
  // Autos live in the player's rooms; each category's Autos are the sum of
  // the rooms assigned to it. Saves from before rooms existed start with one
  // room on Everything, filled up to its limit.
  // Room Capacity used to be bought once for every room; those saves give
  // each of their rooms that many upgrades of its own.
  const purchased = rooms.general.purchasedItems;
  game.autoRooms = normalizeAutoRooms(game.autoRooms, {
    totalAutos: game.autos,
    categories: new Set(Object.keys(rooms)),
    legacyUpgrades: legacyMaxAutoUpgrades(purchased),
  });
  for (const id of Object.keys(purchased)) {
    if (id.startsWith("room-max-auto-")) delete purchased[id];
    // Reasoning was called Effort, and before that Inspiration; its old
    // upgrades (Max and Gain) are gone, and nothing is refunded for them.
    if (id.startsWith("inspiration-") || id.startsWith("effort-")) {
      delete purchased[id];
    }
  }
  // Reasoning never loads above its capacity: saves from when it was Effort
  // may hold far more, and Reasoning over the capacity from an Event would
  // have drained away anyway.
  game.reasoning = Math.min(game.reasoning, reasoningMax(purchased));
  applyCategoryAutos(rooms, game.autoRooms);

  return attachGeneralAliases({
    saveVersion: SAVE_VERSION,
    createdAt: Number.isFinite(record.createdAt) ? record.createdAt : Date.now(),
    savedAt: Number.isFinite(record.savedAt) ? record.savedAt : Date.now(),
    snapshotId: manifest.snapshotId,
    manifestSha256: typeof record.manifestSha256 === "string" ? record.manifestSha256 : undefined,
    manifest,
    globalVisited,
    rooms,
    game,
  });
}

const BASE64_CHUNK = 0x8000;

export function bytesToBase64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK));
  }
  return btoa(binary);
}

export function base64ToBytes(text) {
  if (typeof text !== "string") {
    throw invalid("a binary field is missing");
  }
  let binary;
  try {
    binary = atob(text);
  } catch {
    throw invalid("a binary field is not valid base64");
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Serializes a record as a JSON document the player can keep as a file.
export function exportSave(record, now = Date.now()) {
  const rooms = Object.fromEntries(
    Object.entries(record.rooms).map(([id, room]) => [
      id,
      {
        ...room,
        visited: room.visited.map((chunk) => ({
          index: chunk.index,
          bytes: bytesToBase64(chunk.bytes),
        })),
        expanded: room.expanded.map((chunk) => ({
          index: chunk.index,
          bytes: bytesToBase64(chunk.bytes),
        })),
      },
    ]),
  );
  return JSON.stringify({
    format: EXPORT_FORMAT,
    exportedAt: new Date(now).toISOString(),
    ...record,
    globalVisited: bytesToBase64(record.globalVisited),
    rooms,
  });
}

// Parses an exported document back into a record, validating it fully.
export function importSave(text) {
  let document;
  try {
    document = JSON.parse(text);
  } catch {
    throw invalid("the file is not JSON");
  }
  if (!isPlainObject(document) || document.format !== EXPORT_FORMAT) {
    throw invalid("the file is not a Clickipedia save");
  }
  const record = {
    ...document,
    globalVisited: base64ToBytes(document.globalVisited),
    rooms: isPlainObject(document.rooms)
      ? Object.fromEntries(
          Object.entries(document.rooms).map(([id, room]) => [
            id,
            {
              ...room,
              visited: Array.isArray(room.visited)
                ? room.visited.map((chunk) => ({
                    index: chunk.index,
                    bytes: base64ToBytes(chunk.bytes),
                  }))
                : room.visited,
              expanded: Array.isArray(room.expanded)
                ? room.expanded.map((chunk) => ({
                    index: chunk.index,
                    bytes: base64ToBytes(chunk.bytes),
                  }))
                : room.expanded,
            },
          ]),
        )
      : document.rooms,
  };
  delete record.format;
  delete record.exportedAt;
  // Round-trip through the live form so the stored record is normalized.
  return encodeSave(decodeSave(record), Number.isFinite(record.savedAt) ? record.savedAt : undefined);
}
