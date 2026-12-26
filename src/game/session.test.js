import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";

import { PlayerStore } from "../save/playerStore.js";
import {
  HISTORY_LIMIT,
  MANUAL_HISTORY_LIMIT,
  SaveError,
} from "../save/saveFormat.js";
import { BASE_URL, FakeBucket, expected, fastOptions } from "../testing/fixtureGraph.js";
import { GraphError } from "../wikiGraph/client.js";
import { startSession } from "./session.js";
import topicCatalog from "../../topic-catalog.json";

const ROOT = `snapshots/${expected.snapshotId}/`;

let bucket;
let indexedDB;

beforeEach(() => {
  bucket = new FakeBucket();
  indexedDB = new IDBFactory();
});

// Starts the game the way a page load does: a new store connection and a
// new graph client, sharing only the database and the bucket.
// Sessions start without default categories, so topic unlocking can be
// tested from an empty set; `loadWithDefaults` keeps them.
async function load(extra) {
  const store = await PlayerStore.open({ indexedDB });
  return startSession({
    baseUrl: BASE_URL,
    store,
    graphOptions: fastOptions(bucket, extra),
    defaultRooms: [],
  });
}

async function loadWithDefaults(extra) {
  const store = await PlayerStore.open({ indexedDB });
  return startSession({
    baseUrl: BASE_URL,
    store,
    graphOptions: fastOptions(bucket, extra),
  });
}

async function reload(session, extra) {
  await session.save();
  session.store.close();
  return load(extra);
}

describe("a fresh save", () => {
  it("pins the snapshot latest.json names and opens only the start article", async () => {
    const session = await load();
    expect(session.isNew).toBe(true);
    expect(session.snapshotId).toBe(expected.snapshotId);
    expect(session.articleCount).toBe(expected.counts.articles);
    expect(session.visitedCount).toBe(1);
    expect(session.hasVisited(expected.startArticle.ordinal)).toBe(true);
    expect(session.startArticle).toEqual(expected.startArticle);
    expect(session.game).toMatchObject({ knowledge: 0, autos: 0, history: [] });
  });

  it("is written before the game starts", async () => {
    const session = await load();
    const record = await session.store.load();
    expect(record.snapshotId).toBe(expected.snapshotId);
    expect(record.manifestSha256).toBe(bucket.json("latest.json").manifestSha256);
    expect(record.visitedCount).toBe(1);
  });

  it("remembers when a room has produced Auto activity", async () => {
    const session = await load();
    expect(session.room("general").hasAutoActivity).toBe(false);
    session.recordAutomatedOpen("general", 1);
    expect(session.room("general").hasAutoActivity).toBe(true);
    expect(session.game.articles).toBe(1);
    // One Knowledge per newly opened article, on top of the starter one.
    expect(session.game.knowledge).toBe(1);
    session.recordAutomatedOpen("general", 1);
    expect(session.game.knowledge).toBe(1);
    expect((await reload(session)).room("general").hasAutoActivity).toBe(true);
  });

  it("cannot start without the graph, and leaves no save behind", async () => {
    bucket.offline = true;
    const error = await load({ retries: 1 }).catch((caught) => caught);
    expect(error).toBeInstanceOf(GraphError);
    expect(error.code).toBe("network");
    const store = await PlayerStore.open({ indexedDB });
    expect(await store.load()).toBeNull();
  });
});

describe("snapshot pinning", () => {
  it("keeps an existing save on its snapshot after latest.json is promoted", async () => {
    const first = await load();
    await first.openLink("Cookie Clicker", 0);
    const pinnedHash = first.state.manifestSha256;

    const promoted = bucket.promoteCopy("20260201");
    expect(promoted.manifestSha256).not.toBe(pinnedHash);
    bucket.requests.length = 0;

    const second = await reload(first);
    expect(second.isNew).toBe(false);
    expect(second.snapshotId).toBe(expected.snapshotId);
    expect(second.state.manifestSha256).toBe(pinnedHash);
    expect(second.visitedCount).toBe(2);
    // Reloading does not read the graph pointer or manifest. It only checks
    // for an optional compatible topic-mask revision.
    expect(bucket.requests).toEqual([
      {
        path: `topic-revisions/${expected.snapshotId}/latest.json`,
        cache: "no-cache",
      },
    ]);

    await second.openLink("Café", 0);
    expect(
      bucket.requests
        .slice(1)
        .every((request) => request.path.startsWith(ROOT)),
    ).toBe(true);
  });

  it("starts new saves on the promoted snapshot", async () => {
    const old = await load();
    old.store.close();
    bucket.promoteCopy("20260201");

    indexedDB = new IDBFactory();
    const fresh = await load();
    expect(fresh.isNew).toBe(true);
    expect(fresh.snapshotId).toBe("20260201");
    await fresh.openLink("Cookie Clicker", 0);
    expect(
      bucket.requests
        .filter((request) => request.path !== "latest.json")
        .slice(-2)
        .every((request) => request.path.startsWith("snapshots/20260201/")),
    ).toBe(true);
  });

  it("moves to the new snapshot only after a reset", async () => {
    const first = await load();
    await first.openLink("Cookie Clicker", 0);
    bucket.promoteCopy("20260201");
    expect((await reload(first)).snapshotId).toBe(expected.snapshotId);

    const store = await PlayerStore.open({ indexedDB });
    await store.clear();
    store.close();
    const second = await load();
    expect(second.isNew).toBe(true);
    expect(second.snapshotId).toBe("20260201");
    expect(second.visitedCount).toBe(1);
  });
});

describe("reloading", () => {
  it("keeps the door hint after the current game is erased", async () => {
    const first = await load();
    first.game.doorHintPurchased = true;
    await first.rememberDoorHintPurchase();
    await first.store.clear();
    first.store.close();

    const second = await load();
    expect(second.isNew).toBe(true);
    expect(second.game.doorHintPurchased).toBe(true);
  });

  it("restores progress exactly", async () => {
    const first = await load();
    await first.openLink("cookie Clicker", 0);
    await first.openLink("cafe", 0);
    first.game.knowledge = 42;
    first.setAutos(2);
    first.game.quests = { "quest-1": { complete: true, quest: { id: "quest-1" } } };
    first.game.purchasedItems = { "auto-1": true };
    first.addHistory([{ kind: "article", ordinal: 1, title: "Cookie_Clicker" }, { kind: "quest" }]);
    await first.crawler.run(2);

    const second = await reload(first);
    expect(second.isNew).toBe(false);
    expect(second.visitedCount).toBe(first.visitedCount);
    for (let ordinal = 0; ordinal < second.articleCount; ordinal += 1) {
      expect(second.hasVisited(ordinal)).toBe(first.hasVisited(ordinal));
    }
    expect(second.game).toEqual(first.game);
    expect(second.state.automation).toEqual(first.state.automation);
    expect(second.state.expanded.count).toBe(first.state.expanded.count);
    expect(second.state.createdAt).toBe(first.state.createdAt);
  });

  it("works offline: the save loads and reports the graph as unreachable", async () => {
    const first = await load();
    await first.openLink("Cookie Clicker", 0);
    bucket.offline = true;

    const second = await reload(first, { retries: 0 });
    expect(second.visitedCount).toBe(2);
    expect(second.articleCount).toBe(expected.counts.articles);
    const error = await second.openLink("Café", 0).catch((caught) => caught);
    expect(error).toBeInstanceOf(GraphError);
    expect(error.transient).toBe(true);
    expect(second.visitedCount).toBe(2);

    bucket.offline = false;
    expect((await second.openLink("Café", 0)).status).toBe("opened");
  });

  it("surfaces an unreadable save instead of silently starting over", async () => {
    const first = await load();
    await first.openLink("Cookie Clicker", 0);
    const record = first.record();
    record.globalVisited = record.globalVisited.slice(0, 1);
    await first.store.write(record);
    first.store.close();

    const error = await load().catch((caught) => caught);
    expect(error).toBeInstanceOf(SaveError);
    expect(error.code).toBe("invalid");
    // The damaged save is still there for the player to deal with.
    const store = await PlayerStore.open({ indexedDB });
    expect((await store.load()).snapshotId).toBe(expected.snapshotId);
  });
});

describe("default categories", () => {
  it("starts a game with no categories but Everything unlocked", async () => {
    const session = await loadWithDefaults();
    expect(Object.keys(session.rooms)).toEqual(["general"]);
    expect(session.game.categoryHistory ?? []).toEqual([]);
  });
});

describe("opening links", () => {
  it("does not unlock topic rooms before Door is found", async () => {
    const session = await load();
    const opened = await session.openLink("general", "Cookie Clicker", 0);
    expect(opened.unlocked).toEqual([]);
    expect(Object.keys(session.rooms)).toEqual(["general"]);
  });

  it("does not unlock Architecture when Door is found", async () => {
    const session = await load();
    session.game.doorUnlocked = true;
    const resolveTitle = session.graph.resolveTitle.bind(session.graph);
    session.graph.resolveTitle = async (title) =>
      title === "Door"
        ? { ordinal: 2, isRedirect: false, title: "Door" }
        : resolveTitle(title);
    const topicIndex = (id) =>
      topicCatalog.topics.findIndex((topic) => topic.id === id);
    session.graph.getTopicMask = async () =>
      1n << BigInt(topicIndex("architecture"));

    const opened = await session.openLink("general", "Door", 0);

    expect(opened.unlocked).toEqual([]);
    expect(session.rooms.architecture).toBeUndefined();
  });

  it("does not unlock a category by opening its articles", async () => {
    const session = await load();
    session.game.doorUnlocked = true;
    const opened = await session.openLink("general", "Cookie Clicker", 0);
    expect(opened).toMatchObject({ status: "opened", unlocked: [] });
    expect(Object.keys(session.rooms)).toEqual(["general"]);
  });

  it("unlocks the category picked for a bought room, from its starting article", async () => {
    const session = await load();
    const room = session.addAutoRoom(() => 0);
    expect(room.category).toBe(null);
    expect(room.choices).toHaveLength(3);
    for (const choice of room.choices) {
      expect(session.rooms[choice.category]).toBeUndefined();
    }
    room.choices[0] = { category: "video-games", title: "Cookie Clicker" };

    const unlocked = await session.chooseRoomCategory(room.id, "video-games");

    expect(unlocked.id).toBe("video-games");
    expect(room).toEqual({ id: 2, category: "video-games", autos: 0 });
    expect(session.rooms["video-games"].root).toEqual({
      ordinal: 1,
      title: "Cookie_Clicker",
    });
    // Room progress stays independent.
    const repeated = await session.openLink("video-games", "Café", 1);
    expect(repeated.globalNew).toBe(true);
    expect(session.rooms.general.visited.has(4)).toBe(false);
  });

  it("only offers categories a room's choices name", async () => {
    const session = await load();
    const room = session.addAutoRoom(() => 0);
    expect(await session.chooseRoomCategory(room.id, "not-offered")).toBe(null);
    expect(room.category).toBe(null);
  });

  it("starts a picked category at the start article when its article is missing", async () => {
    const session = await load();
    const room = session.addAutoRoom(() => 0);
    room.choices[0] = { category: "music", title: "No such article" };
    await session.chooseRoomCategory(room.id, "music");
    expect(session.rooms.music.root).toEqual(session.rooms.general.root);
  });

  it("earns Knowledge for new articles, in any room", async () => {
    const session = await load();
    session.unlockRoom(
      topicCatalog.topics
        .map((topic, topicIndex) => ({ ...topic, topicIndex }))
        .find((topic) => topic.id === "video-games"),
      session.rooms.general.root,
    );

    await session.openLink("general", "Cookie Clicker", 0);
    expect(session.game.knowledge).toBe(1);
    await session.openLink("video-games", "Café", 1);
    expect(session.game.knowledge).toBe(2);

    // An Auto earns the same way, once per new article.
    session.recordAutomatedOpen("video-games", 5);
    session.recordAutomatedOpen("video-games", 5);
    expect(session.game.knowledge).toBe(3);
  });

  it("earns a hundredth of a category's currency per article its rooms open", async () => {
    const session = await load();
    session.unlockRoom(
      topicCatalog.topics
        .map((topic, topicIndex) => ({ ...topic, topicIndex }))
        .find((topic) => topic.id === "video-games"),
      session.rooms.general.root,
    );
    for (let i = 0; i < 3; i += 1) {
      session.recordAutomatedOpen("video-games", 1);
    }
    expect(session.game.currencies.culture).toBe(0.03);
    for (let i = 0; i < 97; i += 1) {
      session.recordAutomatedOpen("video-games", 1);
    }
    expect(session.game.currencies.culture).toBe(1);

    // Each Culture level earns one more per hundred articles.
    session.game.purchasedItems = { "level-culture-2": true };
    for (let i = 0; i < 100; i += 1) {
      session.recordAutomatedOpen("video-games", 1);
    }
    expect(session.game.currencies.culture).toBe(3);
    session.game.purchasedItems = {};
    session.game.currencies.culture = 1;

    // Everything earns no currency.
    for (let i = 0; i < 100; i += 1) {
      session.recordAutomatedOpen("general", 1);
    }
    expect(session.game.currencies).toEqual({
      culture: 1,
      geography: 0,
      history: 0,
      stem: 0,
    });

    session.recordAutomatedOpen("video-games", 1);
    const restored = await reload(session);
    expect(restored.game.currencies.culture).toBe(1.01);
  });

  it("earns category currency for articles the player opens by hand", async () => {
    const session = await load();
    session.unlockRoom(
      topicCatalog.topics
        .map((topic, topicIndex) => ({ ...topic, topicIndex }))
        .find((topic) => topic.id === "video-games"),
      session.rooms.general.root,
    );
    // Already opened in another room: new to this one, so it still counts.
    await session.openLink("general", "Cookie Clicker", 0);
    const result = await session.openLink("video-games", "Cookie Clicker", 0);
    expect(result.globalNew).toBe(false);
    expect(session.game.currencies.culture).toBe(0.01);
    // Opening it again in the same room earns nothing more.
    await session.openLink("video-games", "Cookie Clicker", 0);
    expect(session.game.currencies.culture).toBe(0.01);
    // Everything rooms earn none.
    await session.openLink("general", "Café", 1);
    expect(session.game.currencies.culture).toBe(0.01);
  });

  it("gives a room's first Auto an article to open at once", async () => {
    const session = await load();
    const general = session.rooms.general;
    general.automation.credit = 0.4;
    session.setAutos(1);
    expect(general.automation.credit).toBe(1);
    // Later Autos keep the credit earned so far, so opens stay even.
    general.automation.credit = 0.3;
    session.setAutos(2);
    expect(general.automation.credit).toBe(0.3);

    const second = session.addAutoRoom(() => 0);
    await session.chooseRoomCategory(2, second.choices[0].category);
    const category = session.rooms[second.category];
    expect(category.automation.credit).toBe(0);
    session.setAutos(3, { assign: false });
    session.addRoomAuto(2);
    expect(category.automation.credit).toBe(1);
  });

  it("moves Autos between rooms and the unassigned pool", async () => {
    const session = await load();
    session.setAutos(3);
    session.addAutoRoom(() => 0);
    // + needs an unassigned Auto.
    expect(session.addRoomAuto(2)).toBe(false);
    session.setAutos(4, { assign: false });
    expect(session.unassignedAutos).toBe(1);
    expect(session.addRoomAuto(2)).toBe(true);
    expect(session.unassignedAutos).toBe(0);
    expect(session.game.autos).toBe(4);
    expect(session.autoRooms.map((room) => room.autos)).toEqual([3, 1]);
    // - empties into the pool; + takes from it, never from other rooms.
    expect(session.removeRoomAuto(1)).toBe(true);
    expect(session.unassignedAutos).toBe(1);
    expect(session.autoRooms.map((room) => room.autos)).toEqual([2, 1]);
    // Assigned purchases leave the pool alone.
    session.setAutos(5);
    expect(session.unassignedAutos).toBe(1);
    expect(session.autoRooms.map((room) => room.autos)).toEqual([3, 1]);
    // Lowering the count empties the pool first.
    session.setAutos(4);
    expect(session.unassignedAutos).toBe(0);
    expect(session.autoRooms.map((room) => room.autos)).toEqual([3, 1]);
    session.setAutos(20);
    expect(session.removeRoomAuto(1)).toBe(true);
    // A full room takes no more.
    expect(session.addRoomAuto(2)).toBe(false);
    expect(session.addRoomAuto(1)).toBe(true);
  });

  it("puts Autos bought in a room into that room", async () => {
    const session = await load();
    session.setAutos(2);
    session.addAutoRoom(() => 0);
    session.setAutos(3, { roomId: 2 });
    expect(session.autoRooms.map((room) => room.autos)).toEqual([2, 1]);
    expect(session.unassignedAutos).toBe(0);
    session.setAutos(6, { roomId: 1 });
    expect(session.autoRooms.map((room) => room.autos)).toEqual([5, 1]);
    // A full room sends the rest to the unassigned pool.
    session.setAutos(7, { roomId: 1 });
    expect(session.autoRooms.map((room) => room.autos)).toEqual([5, 1]);
    expect(session.unassignedAutos).toBe(1);
  });

  it("upgrades each room's capacity on its own", async () => {
    const session = await load();
    session.addAutoRoom(() => 0);
    expect(session.upgradeRoomCapacity(2)).toBe(true);
    expect(session.upgradeRoomCapacity(2)).toBe(true);
    expect(session.autoRooms[0]).not.toHaveProperty("upgrades");
    expect(session.autoRooms[1].upgrades).toBe(2);
    expect(session.autoCapacity).toBe(12);
    // Filling stops at each room's own limit.
    session.setAutos(12);
    expect(session.autoRooms.map((room) => room.autos)).toEqual([5, 7]);
    expect(session.addRoomAuto(1)).toBe(false);

    const restored = await reload(session);
    expect(restored.autoRooms[1].upgrades).toBe(2);
    expect(restored.autoCapacity).toBe(12);
  });

  it("puts Autos into rooms and drives each category from its rooms", async () => {
    const session = await load();
    expect(session.autoCapacity).toBe(5);
    session.setAutos(5);
    expect(session.autoRooms).toEqual([{ id: 1, category: "general", autos: 5 }]);

    const second = session.addAutoRoom(() => 0);
    expect(session.autoCapacity).toBe(10);
    const topicId = second.choices[0].category;
    await session.chooseRoomCategory(2, topicId);
    session.setAutos(7);
    expect(session.autoRooms[1]).toEqual({ id: 2, category: topicId, autos: 2 });
    expect(session.rooms.general.autos).toBe(5);
    expect(session.rooms[topicId].autos).toBe(2);

    session.setAutos(2);
    expect(session.autoRooms.map((room) => room.autos)).toEqual([2, 0]);

    const restored = await reload(session);
    expect(restored.autoRooms).toEqual(session.autoRooms);
    expect(restored.rooms.general.autos).toBe(2);
  });

  it("opens an article once, by any spelling of its title", async () => {
    const session = await load();
    expect(await session.openLink("cookie Clicker", 0)).toEqual({
      status: "opened",
      ordinal: 1,
      title: "Cookie_Clicker",
    });
    expect(await session.openLink("Cookie_Clicker#Gameplay", 0)).toEqual({
      status: "seen",
      ordinal: 1,
      title: "Cookie_Clicker",
    });
    expect(session.visitedCount).toBe(2);
    expect(session.game.articles).toBe(1);
    expect(session.game.knowledge).toBe(1);
  });

  it("follows redirects to the article and shows its real title", async () => {
    const session = await load();
    expect(await session.openLink("Cafe", 0)).toEqual({ status: "opened", ordinal: 4, title: "Café" });
    expect(await session.openLink("Section redirect", 0)).toEqual({
      status: "opened",
      ordinal: 1,
      title: "Cookie_Clicker",
    });
    expect(await session.openLink("Cookie Clicker", 0)).toMatchObject({ status: "seen" });
  });

  it("recognises links back to the same article, including via a redirect", async () => {
    const session = await load();
    expect(await session.openLink("Incremental game#History", 0)).toMatchObject({
      status: "self",
      ordinal: 0,
    });
    expect(await session.openLink("Idle game", 0)).toMatchObject({ status: "self", ordinal: 0 });
    expect(await session.openLink("Idle game", 1)).toMatchObject({ status: "seen", ordinal: 0 });
    expect(session.visitedCount).toBe(1);
  });

  it("does not open anything that is not an article in the snapshot", async () => {
    const session = await load();
    for (const title of [...expected.notFound, "", "Category:Games", "File:X.png"]) {
      expect(await session.openLink(title, 0), title).toEqual({ status: "missing" });
    }
    expect(session.visitedCount).toBe(1);
  });

  it("counts two simultaneous clicks on one link once", async () => {
    const session = await load();
    const results = await Promise.all([
      session.openLink("Cafe", 0),
      session.openLink("Café", 0),
      session.openLink("cafe", 0),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual(["opened", "seen", "seen"]);
    expect(session.visitedCount).toBe(2);
  });

  it("still opens a redirect when its real title cannot be loaded", async () => {
    const session = await load({ retries: 0 });
    await session.graph.resolveTitle("Cafe");
    bucket.offline = true;
    expect(await session.openLink("Cafe", 0)).toEqual({ status: "opened", ordinal: 4, title: "Cafe" });
  });

  it("sends the crawler to hand-opened articles first", async () => {
    const session = await load();
    await session.openLink("Twin A", 0);
    expect(session.state.automation.priority).toEqual([8]);
    const { opened } = await session.crawler.run(1);
    expect(opened).toEqual([9]);
  });

  it("reaches articles no chain of links leads to once links run out", async () => {
    const session = await load();
    await session.crawler.run(1000, { timeSliceMs: Infinity });
    for (const ordinal of expected.connectivity.unreachableFromStart) {
      expect(session.hasVisited(ordinal)).toBe(true);
    }
    expect(session.visitedCount).toBe(expected.counts.articles);
  });
});

describe("history", () => {
  it("assigns increasing sequence numbers and spawn positions", async () => {
    const session = await load();
    const added = session.addHistory([
      { kind: "article", ordinal: 1, title: "Cookie_Clicker" },
      { kind: "quest" },
      { kind: "article", ordinal: 4, title: "Café" },
    ]);
    expect(added).toEqual([
      { seq: 1, kind: "article", ordinal: 1, title: "Cookie_Clicker", spawn: 1 },
      { seq: 2, kind: "quest" },
      { seq: 3, kind: "article", ordinal: 4, title: "Café", spawn: 2 },
    ]);
    expect(session.game.history).toEqual(added);
    expect(session.game.nextSeq).toBe(4);
  });

  it("stays bounded, dropping the oldest entries but not the one being read", async () => {
    const session = await load();
    const [reading] = session.addHistory([{ kind: "article", ordinal: 1, title: "Cookie_Clicker" }]);
    for (let i = 0; i < HISTORY_LIMIT * 3; i += 1) {
      session.addHistory([{ kind: "article", ordinal: 4, title: "Café" }], reading.seq);
    }
    const { history } = session.game;
    expect(history.length).toBe(MANUAL_HISTORY_LIMIT + 1);
    expect(history[0]).toEqual(reading);
    expect(history[1].seq).toBe(
      HISTORY_LIMIT * 3 + 2 - MANUAL_HISTORY_LIMIT,
    );
    expect(history[history.length - 1].seq).toBe(HISTORY_LIMIT * 3 + 1);

    session.addHistory([{ kind: "quest" }]);
    expect(session.game.history.length).toBe(MANUAL_HISTORY_LIMIT);
    expect(session.game.history[0].seq).not.toBe(reading.seq);
  });

  it("keeps the latest 50 manual activities when Auto history is trimmed", async () => {
    const session = await load();
    for (let index = 0; index < 60; index += 1) {
      session.addHistory([
        index === 59
          ? { kind: "quest" }
          : { kind: "article", ordinal: 1, title: "Cookie_Clicker" },
      ]);
    }
    for (let index = 0; index < 100; index += 1) {
      session.addHistory([
        {
          kind: "article",
          source: "auto",
          ordinal: 4,
          title: "Café",
        },
      ]);
    }

    const manual = session.game.history.filter(
      (entry) => entry.source !== "auto",
    );
    expect(session.game.history).toHaveLength(HISTORY_LIMIT);
    expect(manual).toHaveLength(MANUAL_HISTORY_LIMIT);
    expect(manual[0].seq).toBe(11);
    expect(manual.at(-1).kind).toBe("quest");
    expect(session.room("general").historyDroppedCount).toBe(60);
  });
});

describe("export and import", () => {
  it("moves a game to another browser", async () => {
    const first = await load();
    await first.openLink("Cookie Clicker", 0);
    first.game.knowledge = 77;
    const text = first.exportText();

    indexedDB = new IDBFactory();
    const other = await load();
    expect(other.visitedCount).toBe(1);
    const record = await other.prepareImport(text);
    await other.store.write(record);
    other.store.close();

    const restored = await load();
    expect(restored.isNew).toBe(false);
    expect(restored.visitedCount).toBe(2);
    expect(restored.hasVisited(1)).toBe(true);
    expect(restored.game.knowledge).toBe(77);
  });

  it("keeps an imported save on its own snapshot", async () => {
    const first = await load();
    const text = first.exportText();
    bucket.promoteCopy("20260201");

    indexedDB = new IDBFactory();
    const other = await load();
    expect(other.snapshotId).toBe("20260201");
    await other.store.write(await other.prepareImport(text));
    other.store.close();
    expect((await load()).snapshotId).toBe(expected.snapshotId);
  });

  it("refuses a save whose snapshot is not published here", async () => {
    const first = await load();
    const text = first.exportText();
    for (const path of [...bucket.files.keys()]) {
      if (path.startsWith(ROOT)) {
        bucket.files.delete(path);
      }
    }
    const error = await first.prepareImport(text).catch((caught) => caught);
    expect(error).toBeInstanceOf(GraphError);
    expect(error.status).toBe(404);
  });

  it("refuses a save whose manifest differs from the published one", async () => {
    const first = await load();
    const document = JSON.parse(first.exportText());
    document.manifestSha256 = "0".repeat(64);
    const error = await first.prepareImport(JSON.stringify(document)).catch((caught) => caught);
    expect(error).toBeInstanceOf(GraphError);
    expect(error.code).toBe("corrupt");
  });

  it("refuses files that are not saves", async () => {
    const session = await load();
    await expect(session.prepareImport("{}")).rejects.toBeInstanceOf(SaveError);
  });
});

describe("bought rooms", () => {
  it("wait for a category to be picked, even with Autos in them", async () => {
    const session = await load();
    session.setAutos(5);

    const second = session.addAutoRoom(() => 0);
    expect(second.category).toBe(null);
    expect(second.autos).toBe(0);
    expect(session.rooms.general.autos).toBe(5);

    // An Auto put into a room still choosing does not make it open
    // Everything.
    session.removeRoomAuto(1);
    session.addRoomAuto(2);
    expect(second.category).toBe(null);
    expect(second.autos).toBe(1);
    expect(session.rooms.general.autos).toBe(4);

    await session.chooseRoomCategory(2, second.choices[0].category);
    expect(session.rooms[second.category].autos).toBe(1);
  });

  it("are offered different categories than other rooms still choosing", async () => {
    const session = await load();
    const second = session.addAutoRoom(() => 0);
    const third = session.addAutoRoom(() => 0);
    const offered = new Set(second.choices.map((choice) => choice.category));
    for (const choice of third.choices) {
      expect(offered.has(choice.category)).toBe(false);
    }
  });

  it("keep their choices through a reload", async () => {
    const session = await load();
    const room = session.addAutoRoom(() => 0);
    const reloaded = await reload(session);
    expect(reloaded.autoRooms[1]).toEqual({
      id: 2,
      category: null,
      autos: 0,
      choices: room.choices,
    });
  });

  it("roll choices for rooms saved without a category", async () => {
    const session = await load();
    session.autoRooms.push({ id: 2, category: null, autos: 0 });
    const room = session.ensureRoomChoices(2, () => 0);
    expect(room.choices).toHaveLength(3);
  });
});
