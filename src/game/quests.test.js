import { describe, expect, it } from "vitest";

import questsJson from "../quests.json";
import {
  EARLY_RANDOM_QUEST_DELAY_MS,
  RANDOM_QUEST_MAX_DELAY_MS,
  RANDOM_QUEST_MIN_DELAY_MS,
  RANDOM_QUEST_TIME_LIMIT_MS,
  activeQuest,
  canCompleteQuest,
  drawRandomQuest,
  introQuestsComplete,
  isCategoryOverviewHref,
  questMatches,
  randomQuestDelayMs,
  randomQuestReward,
  offerRandomQuest,
  startQuestTimer,
} from "./quests.js";

const allQuests = [...questsJson.intro, ...questsJson.random];

describe("canCompleteQuest", () => {
  it("rejects list articles", () => {
    expect(canCompleteQuest("List of Roman deities")).toBe(false);
    expect(canCompleteQuest("List_of_Roman_deities")).toBe(false);
    expect(canCompleteQuest("Lists of deities")).toBe(false);
  });

  it("accepts ordinary articles", () => {
    expect(canCompleteQuest("Jupiter (god)")).toBe(true);
    expect(canCompleteQuest("Listeria")).toBe(true);
  });
});

describe("isCategoryOverviewHref", () => {
  it("flags the article a category is about", () => {
    expect(isCategoryOverviewHref("./Category:Greek_letters#%20")).toBe(true);
    expect(isCategoryOverviewHref("./Category:Greek_letters#*")).toBe(true);
    expect(isCategoryOverviewHref("./Category:Greek_letters#*Alphabet")).toBe(true);
  });

  it("accepts ordinary members", () => {
    expect(isCategoryOverviewHref("./Category:Greek_letters")).toBe(false);
    expect(isCategoryOverviewHref("./Category:Greek_letters#Alpha")).toBe(false);
  });
});

describe("questMatches", () => {
  const condiments = allQuests.find(
    (quest) => quest.desc === "Find a condiment.",
  );

  it("accepts articles in the quest's category", () => {
    expect(questMatches(condiments, ["Condiments"], "Ketchup")).toBe(true);
  });

  it("accepts articles named on the quest's list", () => {
    expect(questMatches(condiments, [], "Gochujang")).toBe(true);
    expect(questMatches(condiments, [], "Worcestershire_sauce")).toBe(true);
    expect(questMatches(condiments, [], "Taramasalata")).toBe(true);
  });

  it("rejects other articles", () => {
    expect(questMatches(condiments, ["Sauces"], "Spaghetti")).toBe(false);
    const greek = allQuests.find(
      (quest) => quest.desc === "Find a Greek letter.",
    );
    expect(questMatches(greek, [], "Gochujang")).toBe(false);
  });
});

describe("quests.json", () => {
  it("has three untimed intro quests", () => {
    expect(questsJson.intro).toHaveLength(3);
    for (const quest of questsJson.intro) {
      expect(quest.reward).toBeGreaterThan(0);
    }
  });

  it("has unique ids", () => {
    const ids = allQuests.map((quest) => quest.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("random quests", () => {
  it("start once the intro quests are complete", () => {
    const intro = questsJson.intro;
    const done = Object.fromEntries(
      intro.map((quest) => [quest.id, { complete: true, quest }]),
    );
    expect(introQuestsComplete(done, intro)).toBe(true);
    expect(
      introQuestsComplete({ ...done, [intro[2].id]: { complete: false } }, intro),
    ).toBe(false);
    expect(introQuestsComplete({}, intro)).toBe(false);
  });

  it("finds the open quest", () => {
    expect(activeQuest({ a: { complete: true } })).toBe(null);
    expect(activeQuest({ a: { complete: true }, b: { complete: false } })?.[0]).toBe("b");
  });

  it("wait 30 to 120 seconds between quests", () => {
    expect(randomQuestDelayMs(() => 0)).toBe(RANDOM_QUEST_MIN_DELAY_MS);
    expect(randomQuestDelayMs(() => 0.999999)).toBe(RANDOM_QUEST_MAX_DELAY_MS);
    expect(RANDOM_QUEST_MIN_DELAY_MS).toBe(30_000);
    expect(RANDOM_QUEST_MAX_DELAY_MS).toBe(120_000);
  });

  it("wait 3 seconds between quests before Rooms is unlocked", () => {
    expect(randomQuestDelayMs(() => 0.5, false)).toBe(EARLY_RANDOM_QUEST_DELAY_MS);
    expect(EARLY_RANDOM_QUEST_DELAY_MS).toBe(3_000);
  });

  it("reward an eighth of opened articles, rounded down to the hundred", () => {
    expect(randomQuestReward(0)).toBe(10);
    expect(randomQuestReward(79)).toBe(10);
    expect(randomQuestReward(500)).toBe(60);
    expect(randomQuestReward(799)).toBe(90);
    expect(randomQuestReward(800)).toBe(100);
    expect(randomQuestReward(12_345)).toBe(1500);
  });

  it("avoid offering the same quest twice in a row", () => {
    const pool = questsJson.random;
    for (let i = 0; i < 20; i++) {
      const random = () => i / 20;
      expect(drawRandomQuest(pool, pool[0].id, random).id).not.toBe(pool[0].id);
    }
    expect(drawRandomQuest([pool[0]], pool[0].id).id).toBe(pool[0].id);
  });

  it("fix their reward when offered, and wait to start the clock", () => {
    const quest = questsJson.random[0];
    const offered = offerRandomQuest(quest, 1600);
    expect(offered).toEqual({
      complete: false,
      quest,
      reward: 200,
      awaitingStart: true,
    });
    expect(startQuestTimer(offered, 1000)).toEqual({
      complete: false,
      quest,
      reward: 200,
      expiresAt: 1000 + RANDOM_QUEST_TIME_LIMIT_MS,
    });
    expect(RANDOM_QUEST_TIME_LIMIT_MS).toBe(300_000);
  });
});
