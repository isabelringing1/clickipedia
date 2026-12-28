import { beforeEach, describe, expect, it } from "vitest";

import topicCatalog from "../../topic-catalog.json";
import { MemoryStore } from "../save/playerStore.js";
import { decodeSave, encodeSave } from "../save/saveFormat.js";
import { BASE_URL, FakeBucket, fastOptions } from "../testing/fixtureGraph.js";
import { startSession } from "./session.js";
import { addMask, emptyTopicCounts } from "./topicCounts.js";

// In the fixture, Twin A (8) and Twin B (9) share this topic.
const SHARED_TOPIC = 47;
const TWIN_A = 8;
const TWIN_B = 9;
const sharedCategory = topicCatalog.topics[SHARED_TOPIC].id;

let bucket;

beforeEach(() => {
  bucket = new FakeBucket();
});

function start() {
  return startSession({
    baseUrl: BASE_URL,
    store: new MemoryStore(),
    graphOptions: fastOptions(bucket),
    defaultRooms: [],
    jumpWhenStuck: false,
  });
}

async function unlockShared(session) {
  const room = session.addAutoRoom(() => 0);
  room.choices[0] = { category: sharedCategory, title: "Cookie Clicker" };
  await session.chooseRoomCategory(room.id, sharedCategory);
  return session.rooms[sharedCategory];
}

// Lets mask reads started by opens finish.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("addMask", () => {
  it("counts every topic bit of a mask", () => {
    const counts = emptyTopicCounts();
    addMask(counts, (1n << 63n) | (1n << 2n) | 1n);
    expect(counts[0]).toBe(1);
    expect(counts[2]).toBe(1);
    expect(counts[63]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(3);
  });
});

describe("category progress", () => {
  it("counts articles opened in another room toward the category", async () => {
    const session = await start();
    await session.recountTopicsIfNeeded();
    const room = await unlockShared(session);
    expect(room.topicOpenedCount).toBe(1);
    await session.openLink("general", "Twin A", 0);
    await settle();
    expect(room.topicOpenedCount).toBe(2);
    // Opening it again, in this room, does not count it twice.
    await session.openLink(sharedCategory, "Twin A", 0);
    await settle();
    expect(room.topicOpenedCount).toBe(2);
  });

  it("starts a newly unlocked room with what is already open", async () => {
    const session = await start();
    await session.recountTopicsIfNeeded();
    await session.openLink("general", "Twin A", 0);
    await session.openLink("general", "Twin B", 0);
    await settle();
    const room = await unlockShared(session);
    expect(room.topicOpenedCount).toBe(3);
  });

  it("counts Auto opens from any room", async () => {
    const session = await start();
    await session.recountTopicsIfNeeded();
    const room = await unlockShared(session);
    session.state.globalVisited.add(TWIN_A);
    session.crawlers.get("general").onVisit(TWIN_B);
    session.recordAutomatedOpen("general", TWIN_B);
    await settle();
    // Twin A was marked open without going through the game, so only Twin B
    // counts.
    expect(room.topicOpenedCount).toBe(2);
  });

  it("recounts a save made before counts, once, and keeps the result", async () => {
    const session = await start();
    // Opened before any counts exist, as in an older save.
    session.state.globalVisited.add(TWIN_A);
    session.state.globalVisited.add(TWIN_B);
    const room = await unlockShared(session);
    expect(session.game.topicCounts).toBe(null);
    const recount = session.recountTopicsIfNeeded();
    expect(session.recountTopicsIfNeeded()).toBe(recount);
    expect(await recount).toBe(true);
    expect(session.game.topicCounts.counts[SHARED_TOPIC]).toBe(2);
    expect(room.topicOpenedCount).toBe(3);

    const reloaded = decodeSave(encodeSave(session.state));
    expect(reloaded.game.topicCounts).toEqual(session.game.topicCounts);
  });

  it("counts an article opened during a recount once", async () => {
    const session = await start();
    session.state.globalVisited.add(TWIN_A);
    const room = await unlockShared(session);
    const recount = session.recountTopicsIfNeeded();
    await session.openLink("general", "Twin B", 0);
    await recount;
    await settle();
    expect(session.game.topicCounts.counts[SHARED_TOPIC]).toBe(2);
    expect(room.topicOpenedCount).toBe(3);
  });
});
