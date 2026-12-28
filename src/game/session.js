// One running game: a save, the snapshot it is pinned to, and the crawler.
//
// Nothing here depends on React or the DOM, so the rules that matter most
// (which snapshot a save uses, what counts as opening an article, what gets
// written) can be tested directly.

import {
  GraphClient,
  GraphError,
  fetchManifest,
  loadLatest,
  loadTopicRevision,
  openSnapshot,
} from "../wikiGraph/client.js";
import {
  HISTORY_LIMIT,
  MANUAL_HISTORY_LIMIT,
  createRoomState,
  createSave,
  decodeSave,
  encodeSave,
  exportSave,
  importSave,
} from "../save/saveFormat.js";
import { Crawler } from "./crawler.js";
import { Bitset } from "../save/bitset.js";
import {
  addMask,
  countOpenedTopics,
  emptyTopicCounts,
  hasTopicBit,
  isValidTopicCounts,
  topicCountsKey,
} from "./topicCounts.js";
import {
  applyCategoryAutos,
  assignedAutos,
  claimEmptyCategories,
  createAutoRoom,
  autoCapacity,
  fillAutoRooms,
  nextRoomCapacityCard,
  roomAutoLimit,
  roomUpgrades,
} from "./autoRooms.js";
import topicCatalog from "../../topic-catalog.json";
import { CURRENCY_BY_TOPIC_INDEX, roundCurrency } from "./currencies.js";
import {
  ARTICLES_PER_CURRENCY,
  rollCategoryChoices,
} from "./categoryChoices.js";
import { categoryOutput } from "./categoryLevels.js";

const CATEGORY_HISTORY_LIMIT = 200;
const TOPIC_ROOMS = topicCatalog.topics.map((topic, topicIndex) => ({
  ...topic,
  topicIndex,
}));
// Categories every game starts with, each crawled from the given article
// (or the start article when it cannot be found). None for now: every
// category is unlocked by the player.
const DEFAULT_ROOMS = [];

export class Session {
  constructor({
    baseUrl,
    graph,
    state,
    store,
    profile,
    isNew,
    graphOptions,
    jumpWhenStuck = true,
  }) {
    this.baseUrl = baseUrl;
    // Crawls that run out of links jump to another article in their
    // category rather than stopping (tests of link-following turn it off).
    this.jumpWhenStuck = jumpWhenStuck;
    this.graph = graph;
    this.state = state;
    this.store = store;
    this.profile = profile;
    this.isNew = isNew;
    this.graphOptions = graphOptions;
    this.crawlers = new Map();
    this.automationNovelty = new Map();
    // While the opened articles are being recounted per category (see
    // topicCounts.js): the opened articles the recount covers, and what
    // articles opened since then add to it.
    this.topicSnapshot = null;
    this.topicPending = null;
    this.topicRecount = null;
    for (const room of Object.values(state.rooms)) {
      this.attachCrawler(room);
    }
    this.crawler = this.crawlers.get("general");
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
  }

  get game() {
    return this.state.game;
  }

  get snapshotId() {
    return this.state.snapshotId;
  }

  // When this game began (ms since the epoch), from its save.
  get createdAt() {
    return this.state.createdAt;
  }

  // Articles in the pinned snapshot, including ones no link leads to.
  get articleCount() {
    return this.graph.articleCount;
  }

  // Articles opened so far, including the start article.
  get visitedCount() {
    return this.state.globalVisited.count;
  }

  get startArticle() {
    return this.graph.startArticle;
  }

  hasVisited(ordinal) {
    return this.state.globalVisited.has(ordinal);
  }

  get rooms() {
    return this.state.rooms;
  }

  // The player's rooms of Autos (see autoRooms.js). `rooms` above holds the
  // per-category crawl state they drive.
  get autoRooms() {
    return (this.game.autoRooms ??= [createAutoRoom(1)]);
  }

  // The most Autos the rooms on a category hold together: the limit shown
  // with a category's Autos, which add up across its rooms.
  categoryAutoLimit(categoryId) {
    return this.autoRooms
      .filter(
        (room) =>
          room.category !== null &&
          (this.rooms[room.category] ? room.category : "general") === categoryId,
      )
      .reduce((total, room) => total + roomAutoLimit(room), 0);
  }

  // The most Autos the player may own: every Auto must fit in a room.
  get autoCapacity() {
    return autoCapacity(this.autoRooms);
  }

  // Raises one room's Auto limit by one. Paying for it is up to the caller.
  upgradeRoomCapacity(roomId) {
    const room = this.autoRooms.find((entry) => entry.id === roomId);
    if (!room || !nextRoomCapacityCard(room)) return false;
    room.upgrades = roomUpgrades(room) + 1;
    return true;
  }

  syncCategoryAutos() {
    const idle = Object.values(this.rooms).filter((room) => room.autos === 0);
    claimEmptyCategories(this.autoRooms);
    applyCategoryAutos(this.rooms, this.autoRooms);
    // A category getting its first Auto opens an article straight away: it
    // starts with one article's worth of credit, then earns credit at the
    // usual Autos / SECONDS_PER_AUTO_ARTICLE rate, so later opens (and those
    // of Autos added after) stay evenly spaced.
    for (const room of idle) {
      if (room.autos > 0) room.automation.credit = 1;
    }
  }

  // Autos owned but not in any room: the pool the Rooms page's + buttons
  // take from and its - buttons give back to.
  get unassignedAutos() {
    return Math.max(0, this.game.autos - assignedAutos(this.autoRooms));
  }

  // Puts unassigned Autos into rooms with space.
  fillAutoRooms() {
    fillAutoRooms(this.autoRooms, this.game.autos);
    this.syncCategoryAutos();
  }

  // Sets the number of Autos owned. With `assign`, new ones go into rooms
  // with space (leaving the unassigned pool as it was); without it they join
  // the pool. When the number drops, the pool gives up its Autos first, then
  // the last rooms.
  // With `roomId`, new Autos go into that room (the one the player bought
  // them in) as far as it has space; the rest wait in the unassigned pool.
  // `previous` is the count before this change, for callers that have
  // already written the new count to the save.
  setAutos(
    total,
    { assign = true, roomId = null, previous = this.game.autos } = {},
  ) {
    const added = total - previous;
    const pool = Math.max(0, previous - assignedAutos(this.autoRooms));
    this.game.autos = total;
    let excess = assignedAutos(this.autoRooms) - total;
    for (let i = this.autoRooms.length - 1; i >= 0 && excess > 0; i -= 1) {
      const removed = Math.min(excess, this.autoRooms[i].autos);
      this.autoRooms[i].autos -= removed;
      excess -= removed;
    }
    const target =
      roomId === null
        ? null
        : this.autoRooms.find((room) => room.id === roomId);
    if (assign && added > 0 && target) {
      target.autos += Math.min(
        added,
        Math.max(0, roomAutoLimit(target) - target.autos),
      );
    } else if (assign && added > 0) {
      fillAutoRooms(this.autoRooms, total - pool);
    }
    this.syncCategoryAutos();
  }

  // A bought room waits for the player to pick one of three locked
  // categories (see chooseRoomCategory). With none left to unlock it opens
  // Everything.
  addAutoRoom(random = Math.random) {
    const id = Math.max(0, ...this.autoRooms.map((room) => room.id)) + 1;
    const offered = new Set(
      this.autoRooms.flatMap((room) =>
        (room.choices ?? []).map((choice) => choice.category),
      ),
    );
    const choices = rollCategoryChoices(new Set(Object.keys(this.rooms)), {
      random,
      exclude: offered,
    });
    const room = createAutoRoom(id, 0, null);
    if (choices.length > 0) {
      room.choices = choices;
    } else {
      room.category = "general";
    }
    this.autoRooms.push(room);
    this.syncCategoryAutos();
    return room;
  }

  // Rolls categories for a room saved without a category or choices.
  ensureRoomChoices(roomId, random = Math.random) {
    const room = this.autoRooms.find((entry) => entry.id === roomId);
    if (!room || room.category !== null || room.choices) return room ?? null;
    const choices = rollCategoryChoices(new Set(Object.keys(this.rooms)), {
      random,
    });
    if (choices.length > 0) {
      room.choices = choices;
    } else {
      room.category = "general";
      this.syncCategoryAutos();
    }
    return room;
  }

  // Unlocks one of the categories a room offers, crawled from the offered
  // starting article (or the start article when it cannot be found), and
  // assigns the room to it.
  async chooseRoomCategory(roomId, category) {
    const room = this.autoRooms.find((entry) => entry.id === roomId);
    const choice = room?.choices?.find((entry) => entry.category === category);
    if (!choice) return null;
    const definition = TOPIC_ROOMS.find((topic) => topic.id === category);
    if (!definition) return null;
    let root = this.rooms.general.root;
    try {
      const match = await this.graph.resolveTitle(choice.title);
      if (match !== null) {
        root = { ordinal: match.ordinal, title: await this.canonicalTitle(match) };
      }
    } catch (error) {
      if (!(error instanceof GraphError)) throw error;
    }
    // The room may have been settled while the title was loading.
    if (!room.choices) return this.rooms[room.category] ?? null;
    const unlocked = this.unlockRoom(definition, root);
    room.category = category;
    delete room.choices;
    this.syncCategoryAutos();
    return unlocked;
  }

  // Moves one unassigned Auto into a room.
  addRoomAuto(roomId) {
    const room = this.autoRooms.find((entry) => entry.id === roomId);
    if (!room || room.autos >= roomAutoLimit(room)) return false;
    if (this.unassignedAutos <= 0) return false;
    room.autos += 1;
    this.syncCategoryAutos();
    return true;
  }

  // Moves one Auto out of a room into the unassigned pool.
  removeRoomAuto(roomId) {
    const room = this.autoRooms.find((entry) => entry.id === roomId);
    if (!room || room.autos <= 0) return false;
    room.autos -= 1;
    this.syncCategoryAutos();
    return true;
  }

  setRoomCategory(roomId, category) {
    const room = this.autoRooms.find((entry) => entry.id === roomId);
    if (!room || !this.rooms[category]) return;
    room.category = category;
    this.syncCategoryAutos();
  }

  room(id) {
    const room = this.rooms[id];
    if (!room) {
      throw new RangeError(`room "${id}" is not unlocked`);
    }
    return room;
  }

  // Autos open only articles nobody has opened yet, in any room or by hand:
  // a room's crawl skips links to articles opened elsewhere, and its jumps
  // land only on unopened ones. A room is idle once every article of its
  // category is open.
  attachCrawler(room) {
    const { globalVisited } = this.state;
    const crawler = new Crawler({
      graph: this.graph,
      visited: room.visited,
      expanded: room.expanded,
      automation: room.automation,
      acceptTarget:
        room.topicIndex === null
          ? (ordinal) => !globalVisited.has(ordinal)
          : (ordinal) =>
              !globalVisited.has(ordinal) &&
              this.graph.hasTopic(ordinal, room.topicIndex),
      onVisit: (ordinal) => {
        const globalNew = this.state.globalVisited.add(ordinal);
        this.automationNovelty.set(`${room.id}:${ordinal}`, globalNew);
        if (globalNew) this.countTopicsOf(ordinal);
      },
      jumpWhenStuck: this.jumpWhenStuck,
    });
    this.crawlers.set(room.id, crawler);
    return crawler;
  }

  unlockRoom({ id, label, topicIndex }, root, { recordHistory = true } = {}) {
    if (this.rooms[id]) {
      return this.rooms[id];
    }
    const room = createRoomState({
      id,
      label,
      topicIndex,
      root,
      articleCount: this.articleCount,
    });
    this.rooms[id] = room;
    this.syncTopicProgress(room);
    this.attachCrawler(room);
    if (recordHistory) {
      this.addCategoryHistory("unlock", room);
    }
    return room;
  }

  // Records a category-level event (entering, leaving or unlocking a room,
  // learning a Wisdom entry or understanding a Vital Article)
  // for the history shown on the categories page.
  addCategoryHistory(kind, room) {
    const history = (this.game.categoryHistory ??= []);
    const seq = history.length > 0 ? history[history.length - 1].seq + 1 : 1;
    history.push({ seq, kind, roomId: room.id, label: room.label });
    if (history.length > CATEGORY_HISTORY_LIMIT) {
      history.splice(0, history.length - CATEGORY_HISTORY_LIMIT);
    }
    return history;
  }

  // Unlocks the default categories, quietly (no History entry), including
  // for saves made before they were defaults. Reports whether any changed.
  async unlockDefaultRooms(defaultRooms = DEFAULT_ROOMS) {
    let changed = false;
    for (const { id, rootTitle } of defaultRooms) {
      const definition = TOPIC_ROOMS.find((topic) => topic.id === id);
      if (!definition || this.rooms[id]) continue;
      let root = this.rooms.general.root;
      try {
        const match = await this.graph.resolveTitle(rootTitle);
        if (match !== null) {
          root = {
            ordinal: match.ordinal,
            title: await this.canonicalTitle(match),
          };
        }
      } catch (error) {
        if (!(error instanceof GraphError)) throw error;
      }
      this.unlockRoom(definition, root, { recordHistory: false });
      changed = true;
    }
    return changed;
  }

  // The canonical title of an article, for display.
  async titleOf(ordinal) {
    return (await this.graph.getArticle(ordinal)).title;
  }

  // Handles the player following a link with the given target title from the
  // article `fromOrdinal`. Resolves to one of:
  //   { status: "missing" }                   not an article in this snapshot
  //   { status: "self", ordinal, title }      leads back to the same article
  //   { status: "seen", ordinal, title }      already opened
  //   { status: "opened", ordinal, title }    newly opened
  // Rejects with a GraphError when the graph cannot be read.
  async openLink(roomId, rawTitle, fromOrdinal) {
    const legacyCall = fromOrdinal === undefined;
    if (legacyCall) {
      fromOrdinal = rawTitle;
      rawTitle = roomId;
      roomId = "general";
    }
    const room = this.room(roomId);
    const match = await this.graph.resolveTitle(rawTitle);
    if (match === null) {
      return { status: "missing" };
    }
    const { ordinal } = match;
    if (ordinal === fromOrdinal) {
      return { status: "self", ordinal, title: match.title };
    }
    // Mark the article before any further waiting, so a second click on the
    // same link while a title is loading counts as already opened.
    const roomNew = room.visited.add(ordinal);
    const globalNew = roomNew && this.state.globalVisited.add(ordinal);
    if (globalNew) {
      this.earnForNewArticle(room);
      this.countTopicsOf(ordinal);
    }
    if (roomNew) {
      this.countRoomOpen(room);
      this.crawlers.get(roomId).prioritize(ordinal);
    }
    const title = await this.canonicalTitle(match);
    let topicMask = 0n;
    try {
      topicMask = await this.graph.getTopicMask(ordinal);
    } catch (error) {
      if (!(error instanceof GraphError)) throw error;
    }
    // Categories are unlocked only by picking them for a new room.
    const unlocked = [];
    const result = {
      status: roomNew ? "opened" : "seen",
      ordinal,
      title,
      globalNew,
      topicMask,
      unlocked,
    };
    if (legacyCall) {
      delete result.globalNew;
      delete result.topicMask;
      delete result.unlocked;
    }
    return result;
  }

  recordAutomatedOpen(roomId, ordinal) {
    const room = this.room(roomId);
    room.hasAutoActivity = true;
    this.countRoomOpen(room);
    const noveltyKey = `${roomId}:${ordinal}`;
    const recorded = this.automationNovelty.get(noveltyKey);
    this.automationNovelty.delete(noveltyKey);
    let globalNew = recorded;
    if (recorded === undefined) {
      globalNew = this.state.globalVisited.add(ordinal);
      if (globalNew) this.countTopicsOf(ordinal);
    }
    if (globalNew) {
      this.earnForNewArticle(room);
    }
    return globalNew;
  }

  // A category room's progress: 1 (its root, as rooms always counted) plus
  // the articles of its category opened anywhere. Until a save's first
  // recount is done, rooms keep the progress they had.
  syncTopicProgress(room) {
    const saved = this.game.topicCounts;
    if (room.topicIndex === null || !saved) return;
    let count = saved.counts[room.topicIndex];
    if (this.topicPending) count += this.topicPending[room.topicIndex];
    room.topicOpenedCount = 1 + count;
  }

  // Adds a newly opened article to its categories' counts. `mask` is its
  // topic mask when already read, or null when it could not be read.
  countTopicsOf(ordinal, mask) {
    if (!this.graph.hasTopics) return;
    if (mask === undefined) {
      this.graph.getTopicMask(ordinal).then(
        (read) => this.countTopicsOf(ordinal, read),
        (error) => {
          if (!(error instanceof GraphError)) throw error;
          this.countTopicsOf(ordinal, null);
        },
      );
      return;
    }
    // The running recount already covers it.
    if (this.topicSnapshot?.has(ordinal)) return;
    if (mask === null) {
      // Unreadable now: recount on the next visit rather than drift.
      if (this.game.topicCounts) this.game.topicCounts.key = "stale";
      return;
    }
    if (this.topicPending) {
      addMask(this.topicPending, mask);
    } else if (this.game.topicCounts) {
      addMask(this.game.topicCounts.counts, mask);
    } else {
      return;
    }
    for (const room of Object.values(this.rooms)) {
      if (room.topicIndex !== null && hasTopicBit(mask, room.topicIndex)) {
        if (this.game.topicCounts) {
          this.syncTopicProgress(room);
        } else {
          room.topicOpenedCount += 1;
        }
      }
    }
  }

  // Recounts each category's opened articles when the save has no counts,
  // or counts from other topic masks. Runs in the background; resolves to
  // whether counts were made (false when the graph could not be read: the
  // next visit tries again).
  recountTopicsIfNeeded() {
    if (this.topicRecount) return this.topicRecount;
    const key = topicCountsKey(this.graph);
    const saved = this.game.topicCounts;
    if (!this.graph.hasTopics || (isValidTopicCounts(saved) && saved.key === key)) {
      return Promise.resolve(true);
    }
    const { globalVisited } = this.state;
    this.topicSnapshot = Bitset.fromBytes(globalVisited.size, globalVisited.toBytes());
    this.topicPending = emptyTopicCounts();
    this.topicRecount = countOpenedTopics(this.graph, this.topicSnapshot)
      .then(
        (counts) => {
          for (let index = 0; index < counts.length; index += 1) {
            counts[index] += this.topicPending[index];
          }
          this.game.topicCounts = { key, counts };
          return true;
        },
        (error) => {
          if (!(error instanceof GraphError)) throw error;
          if (isValidTopicCounts(saved)) {
            for (let index = 0; index < saved.counts.length; index += 1) {
              saved.counts[index] += this.topicPending[index];
            }
          }
          return false;
        },
      )
      .finally(() => {
        this.topicSnapshot = null;
        this.topicPending = null;
        this.topicRecount = null;
      })
      .then((done) => {
        if (done) {
          for (const room of Object.values(this.rooms)) this.syncTopicProgress(room);
        }
        return done;
      });
    return this.topicRecount;
  }

  // Each article a category's rooms open earns output/ARTICLES_PER_CURRENCY
  // of its column's currency, `output` following the column's level (see
  // categoryLevels.js), times the Vital Articles' multiplier (see
  // vitalArticles.js). Everything earns none.
  countRoomOpen(room) {
    const currency =
      room.topicIndex === null ? null : CURRENCY_BY_TOPIC_INDEX[room.topicIndex];
    if (!currency) return;
    // Older saves counted whole articles per category; fold those in.
    const carried = (room.currencyProgress ?? 0) + 1;
    room.currencyProgress = 0;
    const balances = (this.game.currencies ??= {});
    balances[currency] = roundCurrency(
      (balances[currency] ?? 0) +
        (carried * categoryOutput(currency, this.game.purchasedItems)) /
          ARTICLES_PER_CURRENCY,
    );
  }

  // A newly opened article earns 1 Knowledge, whatever room opened it. (Category currencies are earned in
  // countRoomOpen.)
  // eslint-disable-next-line no-unused-vars
  earnForNewArticle(room) {
    this.game.articles += 1;
    this.game.knowledge += 1;
  }

  // A link may name a redirect; show the article's own title when it can be
  // looked up, and fall back to the link's title when it cannot.
  async canonicalTitle(match) {
    if (!match.isRedirect) {
      return match.title;
    }
    try {
      return await this.titleOf(match.ordinal);
    } catch (error) {
      if (error instanceof GraphError) {
        return match.title;
      }
      throw error;
    }
  }

  // Appends to the bounded display history and returns the new entries.
  // `keepSeq` protects one entry (the article being read) from eviction.
  addHistory(roomId, items, keepSeq) {
    if (Array.isArray(roomId)) {
      keepSeq = items;
      items = roomId;
      roomId = "general";
    }
    const game = this.room(roomId);
    const added = items.map((item) => {
      const entry = { seq: game.nextSeq, ...item };
      game.nextSeq += 1;
      if (entry.kind === "article") {
        game.spawnCount += 1;
        entry.spawn = game.spawnCount;
      }
      return entry;
    });
    let history = [...game.history, ...added];
    const protectedEntries = new Set(
      history
        .filter((entry) => entry.source !== "auto")
        .slice(-MANUAL_HISTORY_LIMIT)
        .map((entry) => entry.seq),
    );
    if (keepSeq !== undefined) {
      protectedEntries.add(keepSeq);
    }
    for (const entry of history) {
      if (
        (entry.kind === "quest" ||
          entry.kind === "door" ||
          entry.kind === "reopen") &&
        protectedEntries.has(entry.seq) &&
        Number.isInteger(entry.articleSeq)
      ) {
        protectedEntries.add(entry.articleSeq);
      }
    }
    let dropped = 0;
    history = history.filter((entry) => {
      if (entry.source !== "auto" && !protectedEntries.has(entry.seq)) {
        dropped += 1;
        return false;
      }
      return true;
    });
    if (history.length > HISTORY_LIMIT) {
      const excess = history.length - HISTORY_LIMIT;
      let capacityDropped = 0;
      history = history.filter((entry) => {
        if (
          capacityDropped < excess &&
          !protectedEntries.has(entry.seq)
        ) {
          capacityDropped += 1;
          return false;
        }
        return true;
      });
      dropped += capacityDropped;
    }
    if (dropped > 0) {
      game.historyDroppedCount += dropped;
    }
    game.history = history;
    return added;
  }

  record(now) {
    return encodeSave(this.state, now);
  }

  async save(now) {
    await this.store.write(this.record(now));
  }

  async rememberDoorHintPurchase() {
    if (this.profile.doorHintPurchased === true) return;
    this.profile = { ...this.profile, doorHintPurchased: true };
    await this.store.writeProfile(this.profile);
  }

  exportText(now) {
    return exportSave(this.record(now), now);
  }

  // Checks an exported save and returns the record to store. The snapshot it
  // is pinned to must still be published, because the game cannot run
  // without its shards.
  async prepareImport(text) {
    const record = importSave(text);
    await fetchManifest(this.baseUrl, record.snapshotId, record.manifestSha256, this.graphOptions);
    return record;
  }
}

// Loads the existing save or starts a new game.
//
// An existing save is opened on the snapshot it names, using the manifest
// stored inside it: no request is made, and publishing a newer snapshot does
// not move it. Only a new game reads latest.json, and its pin is written
// before the game starts.
export async function startSession({
  baseUrl,
  store,
  graphOptions,
  now = Date.now(),
  defaultRooms = DEFAULT_ROOMS,
  jumpWhenStuck = true,
}) {
  const profile = await store.loadProfile();
  const record = await store.load();
  if (record !== null) {
    const state = decodeSave(record);
    state.game.doorHintPurchased =
      state.game.doorHintPurchased || profile.doorHintPurchased === true;
    if (state.game.doorHintPurchased && profile.doorHintPurchased !== true) {
      profile.doorHintPurchased = true;
      await store.writeProfile(profile);
    }
    const graph = new GraphClient({
      baseUrl,
      manifest: state.manifest,
      manifestSha256: state.manifestSha256,
      options: graphOptions,
    });
    try {
      graph.applyTopicRevision(
        await loadTopicRevision(
          baseUrl,
          {
            snapshotId: state.snapshotId,
            manifestSha256: state.manifestSha256,
            articleCount: graph.articleCount,
            catalogSha256: graph.manifest.topics?.source?.catalogSha256,
          },
          { ...graphOptions, retries: 0 },
        ),
      );
    } catch (error) {
      if (!(error instanceof GraphError)) throw error;
      // Revisions are optional overlays. The immutable masks in the save's
      // snapshot remain the safe offline and not-yet-published fallback.
    }
    const session = new Session({
      baseUrl,
      graph,
      state,
      store,
      profile,
      isNew: false,
      graphOptions,
      jumpWhenStuck,
    });
    await session.unlockDefaultRooms(defaultRooms);
    return session;
  }

  const latest = await loadLatest(baseUrl, graphOptions);
  const graph = await openSnapshot(baseUrl, latest, graphOptions);
  try {
    graph.applyTopicRevision(
      await loadTopicRevision(
        baseUrl,
        {
          snapshotId: latest.snapshotId,
          manifestSha256: latest.manifestSha256,
          articleCount: graph.articleCount,
          catalogSha256: graph.manifest.topics?.source?.catalogSha256,
        },
        { ...graphOptions, retries: 0 },
      ),
    );
  } catch (error) {
    if (!(error instanceof GraphError)) throw error;
  }
  const state = createSave({
    manifest: graph.manifest,
    manifestSha256: latest.manifestSha256,
    now,
  });
  state.game.doorHintPurchased = profile.doorHintPurchased === true;
  const session = new Session({
    baseUrl,
    graph,
    state,
    store,
    profile,
    isNew: true,
    graphOptions,
    jumpWhenStuck,
  });
  await session.unlockDefaultRooms(defaultRooms);
  await session.save(now);
  return session;
}
