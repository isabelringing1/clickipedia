import { describe, expect, it } from "vitest";

import { expected, readFixtureFiles } from "../testing/fixtureGraph.js";
import {
  EXPORT_FORMAT,
  HISTORY_LIMIT,
  MANUAL_HISTORY_LIMIT,
  NO_SOURCE,
  PRIORITY_LIMIT,
  SAVE_VERSION,
  SaveError,
  base64ToBytes,
  bytesToBase64,
  createSave,
  decodeSave,
  encodeSave,
  exportSave,
  importSave,
} from "./saveFormat.js";

const files = readFixtureFiles();
const manifest = JSON.parse(
  new TextDecoder().decode(files.get(`snapshots/${expected.snapshotId}/manifest.json`)),
);
const manifestSha256 = "a".repeat(64);

function freshState() {
  return createSave({ manifest: structuredClone(manifest), manifestSha256, now: 1000 });
}

// A game a few moves in: articles 0, 1, 2 open, 0 fully followed.
function playedState() {
  const state = freshState();
  state.visited.add(1);
  state.visited.add(2);
  state.globalVisited.add(1);
  state.globalVisited.add(2);
  state.expanded.add(0);
  state.automation.bots[0] = { source: 1, cursor: 2 };
  state.automation.scanCursor = 3;
  state.automation.priority = [2];
  state.automation.credit = 0.4;
  state.game.knowledge = 28;
  state.game.autos = 3;
  state.rooms.general.autos = 3;
  state.game.autoRooms[0].autos = 3;
  state.game.quests = { "quest-1": { complete: true, quest: { id: "quest-1", reward: 25 } } };
  state.game.purchasedItems = { "auto-1": true };
  state.game.history = [
    {
      seq: 1,
      kind: "article",
      ordinal: 1,
      title: "Cookie_Clicker",
      spawn: 1,
      alreadyOpened: true,
      unblockedAutos: true,
      unlockedTopic: { id: "video-games", label: "Video games" },
    },
    {
      seq: 2,
      kind: "quest",
      articleSeq: 1,
      title: "Cookie_Clicker",
    },
    {
      seq: 3,
      kind: "article",
      source: "auto",
      ordinal: 2,
      title: 'It\'s_a_"Quote"',
      spawn: 2,
    },
  ];
  state.game.nextSeq = 4;
  state.game.spawnCount = 2;
  state.rooms.general.hasAutoActivity = true;
  return state;
}

function codeOf(run) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(SaveError);
    return error.code;
  }
  return "accepted";
}

describe("createSave", () => {
  it("starts with only the start article open, pinned to the snapshot", () => {
    const state = freshState();
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.snapshotId).toBe(expected.snapshotId);
    expect(state.manifestSha256).toBe(manifestSha256);
    expect(state.visited.size).toBe(expected.counts.articles);
    expect(state.visited.count).toBe(1);
    expect(state.visited.has(expected.startArticle.ordinal)).toBe(true);
    expect(state.expanded.count).toBe(0);
    expect(state.automation.bots).toEqual([{ source: NO_SOURCE, cursor: 0 }]);
    expect(state.rooms.general.showAutos).toBe(true);
    expect(state.game).toMatchObject({
      knowledge: 0,
      autos: 0,
      history: [],
      nextSeq: 1,
      showAutos: true,
    });
  });
});

describe("encodeSave and decodeSave", () => {
  it("round-trip a game in progress", () => {
    const state = playedState();
    const record = encodeSave(state, 2000);
    expect(record.globalVisited).toBeInstanceOf(Uint8Array);
    expect(record.rooms.general.visited).toBeInstanceOf(Array);
    expect(record.visitedCount).toBe(3);
    expect(record.savedAt).toBe(2000);
    expect(record.createdAt).toBe(1000);

    const decoded = decodeSave(structuredClone(record));
    expect(decoded.snapshotId).toBe(state.snapshotId);
    expect(decoded.manifest).toEqual(manifest);
    expect(decoded.visited.count).toBe(3);
    expect([0, 1, 2].every((ordinal) => decoded.visited.has(ordinal))).toBe(true);
    expect(decoded.expanded.count).toBe(1);
    expect(decoded.automation).toEqual(state.automation);
    expect(decoded.game).toEqual(state.game);
    expect(encodeSave(decoded, 2000)).toEqual(record);
  });

  it("persists unread topic markers and article unlock history", () => {
    const state = playedState();
    state.rooms.general.newlyUnlocked = true;
    state.rooms.general.hasAutoActivity = true;
    state.rooms.general.showAutos = false;
    state.game.showAutos = false;
    state.game.hasLeftGeneralRoom = true;
    state.game.doorUnlocked = true;
    state.game.doorHintPurchased = true;
    state.game.understoodVitalArticles = {
      Culture: true,
      Mathematics: true,
    };
    state.game.viewedVitalArticleSequences = {
      Human: true,
    };
    state.game.lastRoomId = "video-games";
    state.game.lastView = "topics";
    state.game.history.push({
      seq: 4,
      kind: "door",
      articleSeq: 3,
      title: "Door",
    });
    state.game.history.push({
      seq: 5,
      kind: "reopen",
      articleSeq: 3,
      ordinal: 2,
      title: 'It\'s_a_"Quote"',
    });
    state.game.nextSeq = 6;
    const decoded = decodeSave(encodeSave(state));
    expect(decoded.rooms.general.newlyUnlocked).toBe(true);
    expect(decoded.rooms.general.hasAutoActivity).toBe(true);
    expect(decoded.rooms.general.showAutos).toBe(false);
    expect(decoded.game.showAutos).toBe(false);
    expect(decoded.game.hasLeftGeneralRoom).toBe(true);
    expect(decoded.game.doorUnlocked).toBe(true);
    expect(decoded.game.doorHintPurchased).toBe(true);
    expect(decoded.game.understoodVitalArticles).toEqual({
      Culture: true,
      Mathematics: true,
    });
    expect(decoded.game.viewedVitalArticleSequences).toEqual({
      Human: true,
    });
    expect(decoded.game.lastRoomId).toBe("video-games");
    expect(decoded.game.lastView).toBe("topics");
    expect(decoded.game.history.at(-2)).toEqual({
      seq: 4,
      kind: "door",
      articleSeq: 3,
      title: "Door",
    });
    expect(decoded.game.history.at(-1)).toEqual({
      seq: 5,
      kind: "reopen",
      articleSeq: 3,
      ordinal: 2,
      title: 'It\'s_a_"Quote"',
    });
    expect(decoded.game.history[0].unlockedTopic).toEqual({
      id: "video-games",
      label: "Video games",
    });
    expect(decoded.game.history[0].alreadyOpened).toBe(true);
  });

  it("migrates the General room preference from older saves", () => {
    const record = encodeSave(playedState());
    delete record.game.showAutos;
    delete record.game.understoodVitalArticles;
    delete record.game.viewedVitalArticleSequences;
    record.rooms.general.showAutos = false;
    const game = decodeSave(record).game;
    expect(game.showAutos).toBe(false);
    expect(game.understoodVitalArticles).toEqual({});
    expect(game.viewedVitalArticleSequences).toEqual({});
  });

  it("migrates per-room Autos into one room on Everything", () => {
    const record = encodeSave(playedState());
    delete record.game.articles;
    delete record.game.wisdom;
    delete record.game.autos;
    delete record.game.autoRooms;
    record.rooms.general.autos = 2;
    record.rooms.general.purchasedItems = {
      "auto-opener-1": true,
      "auto-opener-2": true,
    };
    const topicRoom = structuredClone(record.rooms.general);
    topicRoom.id = "example";
    topicRoom.label = "Example";
    topicRoom.autos = 1;
    topicRoom.purchasedItems = { "auto-opener-1": true };
    record.rooms.example = topicRoom;

    const decoded = decodeSave(record);
    expect(decoded.game).toMatchObject({
      articles: 0,
      wisdom: 0,
      autos: 3,
    });
    expect(decoded.game.autoRooms).toEqual([
      { id: 1, category: "general", autos: 3 },
    ]);
    expect(decoded.rooms.general.autos).toBe(3);
    expect(decoded.rooms.example.autos).toBe(0);
    expect(decoded.game.purchasedItems["auto-opener-3"]).toBe(true);
  });

  it("adds rooms for migrated Autos beyond one room's limit", () => {
    const record = encodeSave(playedState());
    record.game.autos = 25;
    delete record.game.autoRooms;
    const decoded = decodeSave(record);
    expect(decoded.game.autoRooms).toEqual([
      { id: 1, category: "general", autos: 5 },
      { id: 2, category: "general", autos: 5 },
      { id: 3, category: "general", autos: 5 },
      { id: 4, category: "general", autos: 5 },
      { id: 5, category: "general", autos: 5 },
    ]);
    expect(decoded.rooms.general.autos).toBe(25);
  });

  it("derives category Autos from rooms and repairs invalid rooms", () => {
    const record = encodeSave(playedState());
    record.game.autos = 5;
    record.game.autoRoles = { opener: 3, thinker: 1, meditator: 1 };
    record.game.autoRooms = [
      { id: 1, category: "general", autos: 4 },
      { id: 2, category: "missing-topic", autos: 4 },
      { id: 2, category: "general", autos: 1 },
    ];

    const decoded = decodeSave(record);
    expect(decoded.game.autos).toBe(5);
    expect(decoded.game).not.toHaveProperty("autoRoles");
    expect(decoded.game.autoRooms).toEqual([
      { id: 1, category: "general", autos: 4 },
      { id: 2, category: "general", autos: 1 },
    ]);
    expect(decoded.rooms.general.autos).toBe(5);
  });

  it("gives every room the Room Capacity bought before it was per room", () => {
    const record = encodeSave(playedState());
    record.game.autos = 4;
    record.rooms.general.purchasedItems["room-max-auto-1"] = true;
    record.rooms.general.purchasedItems["room-max-auto-2"] = true;
    record.game.autoRooms = [
      { id: 1, category: "general", autos: 4 },
      { id: 2, category: "general", autos: 0 },
    ];

    const decoded = decodeSave(record);
    expect(decoded.game.autoRooms.map((room) => room.upgrades)).toEqual([2, 2]);
    expect(decoded.rooms.general.purchasedItems).not.toHaveProperty(
      "room-max-auto-1",
    );
    // Once moved onto the rooms, they are not given again.
    const again = decodeSave(encodeSave(decoded));
    expect(again.game.autoRooms.map((room) => room.upgrades)).toEqual([2, 2]);
  });

  it("turns Effort into Reasoning, capped, and drops its old upgrades", () => {
    const record = encodeSave(playedState());
    delete record.game.reasoning;
    record.game.effort = 45000;
    record.game.effortMaxRevealed = true;
    const purchased = record.rooms.general.purchasedItems;
    purchased["effort-max-1"] = true;
    purchased["effort-gain-1"] = true;
    purchased["inspiration-max-2"] = true;
    purchased["reasoning-expand-1"] = true;

    const decoded = decodeSave(record);
    expect(decoded.game.reasoning).toBe(220);
    expect(decoded.game).not.toHaveProperty("effort");
    expect(decoded.game).not.toHaveProperty("effortMaxRevealed");
    expect(decoded.game.reasoningExpandRevealed).toBe(0);
    expect(decoded.game.reasoningExpandBoughtAt).toBeNull();
    const kept = decoded.rooms.general.purchasedItems;
    expect(kept).not.toHaveProperty("effort-max-1");
    expect(kept).not.toHaveProperty("effort-gain-1");
    expect(kept).not.toHaveProperty("inspiration-max-2");
    expect(kept["reasoning-expand-1"]).toBe(true);
  });

  it("round-trips the Reasoning upgrades' reveal state", () => {
    const state = playedState();
    state.game.reasoning = 42;
    state.game.reasoningThinkerRevealed = true;
    state.game.reasoningExpandRevealed = 3;
    state.game.reasoningExpandBoughtAt = 123456;
    const decoded = decodeSave(encodeSave(state));
    expect(decoded.game).toMatchObject({
      reasoning: 42,
      reasoningThinkerRevealed: true,
      reasoningExpandRevealed: 3,
      reasoningExpandBoughtAt: 123456,
    });
  });

  it("round-trips the quest and event cooldowns, dropping bad ones", () => {
    const state = playedState();
    state.game.questCooldown = { readyAt: 5000, ms: 60000 };
    state.game.eventCooldown = { readyAt: "soon", ms: 300000 };
    const decoded = decodeSave(encodeSave(state));
    expect(decoded.game.questCooldown).toEqual({ readyAt: 5000, ms: 60000 });
    expect(decoded.game.eventCooldown).toBeNull();
  });

  it("round-trips the Geneses history, dropping bad entries", () => {
    const state = playedState();
    state.game.genesisCount = 2;
    state.game.genesisHistory = [
      { number: 1, years: 3, harvests: "gjp" },
      { number: 2, years: 2, harvests: "xx" },
      { number: 3, name: "  Atlantis ", years: 1, harvests: "g", won: true },
      { number: 4, name: "   ", years: 1, harvests: "p" },
    ];
    const decoded = decodeSave(encodeSave(state));
    expect(decoded.game.genesisCount).toBe(2);
    expect(decoded.game.genesisHistory).toEqual([
      { number: 1, years: 3, harvests: "gjp" },
      { number: 3, name: "Atlantis", years: 1, harvests: "g", won: true },
      { number: 4, years: 1, harvests: "p" },
    ]);
  });

  it("keeps the Geneses record and pending civilization", () => {
    const state = playedState();
    state.game.genesisRecord = 40;
    state.game.genesisPending = { years: 55 };
    const decoded = decodeSave(encodeSave(state));
    expect(decoded.game.genesisRecord).toBe(40);
    expect(decoded.game.genesisPending).toEqual({ years: 55 });
  });

  it("keeps the last civilization's skills, cleaning bad counts", () => {
    const state = playedState();
    state.game.genesisSkills = {
      heritage: 3,
      navigation: 0,
      diplomacy: 1,
      science: 2,
    };
    expect(decodeSave(encodeSave(state)).game.genesisSkills).toEqual(
      state.game.genesisSkills,
    );
    const record = encodeSave(playedState());
    record.game.genesisSkills = { heritage: -2, science: 1.5, bogus: 4 };
    expect(decodeSave(record).game.genesisSkills).toEqual({
      heritage: 0,
      navigation: 0,
      diplomacy: 0,
      science: 0,
    });
    // An older save's ids are read as today's.
    record.game.genesisSkills = { collaboration: 4, oralTradition: 2, science: 1 };
    expect(decodeSave(record).game.genesisSkills).toEqual({
      heritage: 4,
      navigation: 0,
      diplomacy: 2,
      science: 1,
    });
    record.game.genesisSkills = { vitality: 3, navigation: 1 };
    expect(decodeSave(record).game.genesisSkills).toMatchObject({ heritage: 3, navigation: 1 });
    delete record.game.genesisSkills;
    expect(decodeSave(record).game.genesisSkills).toEqual({
      heritage: 0,
      navigation: 0,
      diplomacy: 0,
      science: 0,
    });
  });

  it("drops an old save's Geneses tickets", () => {
    const record = encodeSave(playedState());
    record.game.genesisTickets = 4;
    expect(decodeSave(record).game).not.toHaveProperty("genesisTickets");
  });

  it("takes an old save's Geneses record from its history", () => {
    const record = encodeSave(playedState());
    delete record.game.genesisRecord;
    delete record.game.genesisPending;
    record.game.genesisHistory = [
      { number: 1, years: 12, harvests: "g" },
      { number: 2, years: 30, harvests: "j" },
      { number: 3, years: 7, harvests: "p" },
    ];
    const decoded = decodeSave(record);
    expect(decoded.game.genesisRecord).toBe(30);
    expect(decoded.game.genesisPending).toBe(null);
  });

  it("produces records that do not alias live state", () => {
    const state = playedState();
    const record = encodeSave(state);
    state.visited.add(5);
    state.game.history.push({ seq: 4, kind: "quest" });
    state.automation.bots[0].cursor = 99;
    expect(decodeSave(record).visited.has(5)).toBe(false);
    expect(record.rooms.general.history.length).toBe(3);
    expect(record.rooms.general.automation.bots[0].cursor).toBe(2);
  });

  it("rejects records that are not saves", () => {
    const good = encodeSave(playedState());
    const cases = {
      "null": null,
      "array": [],
      "no version": { ...good, saveVersion: undefined },
      "zero version": { ...good, saveVersion: 0 },
      "no manifest": { ...good, manifest: undefined },
      "other snapshot": { ...good, snapshotId: "20990101" },
      "wrong article count": { ...good, articleCount: 11 },
      "short bitset": { ...good, globalVisited: good.globalVisited.slice(0, 1) },
      "long bitset": { ...good, globalVisited: new Uint8Array(3) },
      "bits past the end": { ...good, globalVisited: new Uint8Array([0xff, 0xff]) },
      "bitset as array": { ...good, globalVisited: [...good.globalVisited] },
      "no game": { ...good, game: undefined },
      "bad knowledge": { ...good, game: { ...good.game, knowledge: "lots" } },
      "infinite knowledge": { ...good, game: { ...good.game, knowledge: Infinity } },
      "no quests": { ...good, game: { ...good.game, quests: null } },
      "history not a list": {
        ...good,
        rooms: {
          ...good.rooms,
          general: { ...good.rooms.general, history: {} },
        },
      },
      "history out of order": {
        ...good,
        rooms: {
          ...good.rooms,
          general: {
            ...good.rooms.general,
            history: [good.rooms.general.history[1], good.rooms.general.history[0]],
          },
        },
      },
      "history ordinal out of range": {
        ...good,
        rooms: {
          ...good.rooms,
          general: {
            ...good.rooms.general,
            history: [{ seq: 1, kind: "article", ordinal: 10, title: "X", spawn: 1 }],
          },
        },
      },
      "history entry of unknown kind": {
        ...good,
        rooms: {
          ...good.rooms,
          general: {
            ...good.rooms.general,
            history: [{ seq: 1, kind: "mystery" }],
          },
        },
      },
    };
    for (const [label, record] of Object.entries(cases)) {
      expect(codeOf(() => decodeSave(record)), label).toBe("invalid");
    }
    expect(codeOf(() => decodeSave(good))).toBe("accepted");
  });

  it("refuses saves from a newer version instead of misreading them", () => {
    const record = { ...encodeSave(playedState()), saveVersion: SAVE_VERSION + 1 };
    expect(codeOf(() => decodeSave(record))).toBe("unsupported");
  });

  it("rejects a save whose manifest uses an unknown graph format", () => {
    const record = encodeSave(playedState());
    record.manifest = { ...record.manifest, schemaVersion: 2 };
    expect(codeOf(() => decodeSave(record))).toBe("invalid");
  });

  it("repairs automation state that contradicts the bitsets", () => {
    const record = encodeSave(playedState());
    record.rooms.general.automation = {
      // Article 0 is already fully followed; 7 was never opened.
      bots: [{ source: 0, cursor: 1 }, { source: 1, cursor: 0 }],
      scanCursor: 9999,
      priority: [7, 2, 0, -1, "x", 1],
      credit: -5,
    };
    expect(decodeSave(record).automation).toEqual({
      bots: [{ source: NO_SOURCE, cursor: 0 }],
      scanCursor: 0,
      priority: [2, 1],
      credit: 0,
    });

    record.rooms.general.automation = undefined;
    expect(decodeSave(record).automation).toEqual({
      bots: [{ source: NO_SOURCE, cursor: 0 }],
      scanCursor: 0,
      priority: [],
      credit: 0,
    });
  });

  it("keeps the start article open and expanded articles opened", () => {
    const record = encodeSave(playedState());
    const replacement = freshState();
    replacement.visited.add(2);
    replacement.expanded.add(2);
    replacement.expanded.add(4);
    record.rooms.general.visited = replacement.visited.toChunks();
    record.rooms.general.expanded = replacement.expanded.toChunks();
    const decoded = decodeSave(record);
    expect(decoded.visited.has(0)).toBe(true);
    expect(decoded.visited.count).toBe(2);
    expect(decoded.expanded.has(2)).toBe(true);
    expect(decoded.expanded.has(4)).toBe(false);
    expect(decoded.expanded.count).toBe(1);
  });

  it("bounds history and the priority queue", () => {
    const state = playedState();
    state.game.history = Array.from({ length: HISTORY_LIMIT + 40 }, (_, index) => ({
      seq: index + 1,
      kind: "article",
      ordinal: 1,
      title: "Cookie_Clicker",
      spawn: index + 1,
    }));
    state.game.nextSeq = 5;
    state.automation.priority = Array.from({ length: PRIORITY_LIMIT + 10 }, () => 2);
    const decoded = decodeSave(encodeSave(state));
    expect(decoded.game.history.length).toBe(MANUAL_HISTORY_LIMIT);
    expect(decoded.game.history[0].seq).toBe(91);
    // nextSeq can never collide with an existing entry.
    expect(decoded.game.nextSeq).toBe(HISTORY_LIMIT + 41);
    expect(decoded.automation.priority.length).toBe(PRIORITY_LIMIT);
  });
});

describe("base64", () => {
  it("round-trips every byte value and large inputs", () => {
    const all = Uint8Array.from({ length: 256 }, (_, index) => index);
    expect([...base64ToBytes(bytesToBase64(all))]).toEqual([...all]);
    expect(bytesToBase64(new Uint8Array(0))).toBe("");
    const large = new Uint8Array(900_000).map((_, index) => (index * 31) & 0xff);
    const copy = base64ToBytes(bytesToBase64(large));
    expect(copy.length).toBe(large.length);
    expect(copy.every((byte, index) => byte === large[index])).toBe(true);
  });

  it("rejects invalid input", () => {
    expect(codeOf(() => base64ToBytes("***"))).toBe("invalid");
    expect(codeOf(() => base64ToBytes(undefined))).toBe("invalid");
  });
});

describe("export and import", () => {
  it("round-trips through a JSON document", () => {
    const record = encodeSave(playedState(), 2000);
    const text = exportSave(record, 3000);
    const document = JSON.parse(text);
    expect(document.format).toBe(EXPORT_FORMAT);
    expect(document.snapshotId).toBe(expected.snapshotId);
    expect(typeof document.globalVisited).toBe("string");
    expect(typeof document.rooms.general.visited[0].bytes).toBe("string");
    expect(importSave(text)).toEqual(record);
  });

  it("rejects files that are not exported saves", () => {
    const text = exportSave(encodeSave(playedState()));
    const document = JSON.parse(text);
    const cases = {
      "not json": "not json",
      "wrong format": JSON.stringify({ ...document, format: "something-else" }),
      "json array": "[]",
      "missing bitset": JSON.stringify({ ...document, globalVisited: undefined }),
      "bad base64": JSON.stringify({ ...document, globalVisited: "!!!" }),
      "truncated bitset": JSON.stringify({ ...document, globalVisited: "AA==" }),
      "tampered count": JSON.stringify({ ...document, articleCount: 5 }),
    };
    for (const [label, value] of Object.entries(cases)) {
      expect(codeOf(() => importSave(value)), label).toBe("invalid");
    }
    expect(codeOf(() => importSave(JSON.stringify({ ...document, saveVersion: 99 })))).toBe(
      "unsupported",
    );
  });

  it("recomputes counts instead of trusting the file", () => {
    const document = JSON.parse(exportSave(encodeSave(playedState())));
    document.visitedCount = 9_999_999;
    expect(importSave(JSON.stringify(document)).visitedCount).toBe(3);
  });
});
