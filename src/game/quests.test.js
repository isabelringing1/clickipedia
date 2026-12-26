import { describe, expect, it } from "vitest";

import questsJson from "../quests.json";
import {
  EARLY_QUEST_COOLDOWN_MS,
  MAX_QUEST_DIFFICULTY,
  QUEST_DIFFICULTY_UNLOCK,
  QUEST_REWARD_BOOST,
  QUEST_TIME_LIMIT_MS,
  QUEST_COOLDOWN_MS,
  activeQuest,
  canCompleteQuest,
  claimQuest,
  isUnclaimedQuest,
  drawRandomQuest,
  expireQuest,
  isTimedQuest,
  introQuestsComplete,
  isCategoryOverviewHref,
  nextIntroQuest,
  nextRandomQuest,
  offerQuest,
  questCooldownMs,
  questMatches,
  randomQuestReward,
  offerRandomQuest,
  timeOpenQuest,
  unlockedQuests,
} from "./quests.js";
import questArticles from "../questArticles.json";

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
  // Wikipedia often files a quest's best-known answers only in a subcategory
  // (a famous article gets a category of its own), so these must still count.
  it.each([
    ["Find a U.S. President.", ["19th-century presidents of the United States"], "Ulysses S. Grant"],
    ["Find a U.S. President.", ["20th-century presidents of the United States"], "John F. Kennedy"],
    ["Find a big cat.", ["Cheetah"], "Cheetah"],
    ["Find a big cat.", ["Tigers"], "Bengal tiger"],
    ["Find a Roman God.", ["Roman war goddesses"], "Bellona (goddess)"],
    ["Find an Olympic event.", ["Summer Olympic disciplines in athletics"], "Pole vault"],
    ["Find a Shakespeare play.", ["Henriad"], "Henry V (play)"],
    ["Find a citrus fruit.", ["Citrus hybrids"], "Clementine"],
    ["Find a citrus fruit.", ["Citron"], "Buddha's hand"],
    ["Find a citrus fruit.", ["Oranges (fruit)"], "Blood orange"],
    ["Find a citrus fruit.", ["Limes (fruit)"], "Key lime"],
    // The main article of "Oranges (fruit)", so that category is dropped
    // from its page; it counts by name instead.
    ["Find a citrus fruit.", ["Cocktail garnishes", "Fruits originating in Asia"], "Orange_(fruit)"],
    // Most languages sit only in subcategories ("Programming languages
    // created in 1959"), so they count by name from the list.
    ["Find a programming language.", ["Programming languages created in 1949", "Embedded systems"], "Assembly language"],
    ["Find a programming language.", ["Procedural programming languages"], "COBOL"],
    ["Find a programming language.", ["Programming languages created in 1974"], "SQL"],
    ["Find a programming language.", ["Low-level programming languages"], "WebAssembly"],
    ["Find a gemstone.", ["Diamond"], "Diamond"],
    ["Find a gemstone.", ["Quartz gemstones"], "Amethyst"],
    ["Find a phobia.", ["Zoophobias"], "Ophidiophobia"],
    ["Find a type of Coffee.", ["Espresso drinks"], "Flat white"],
    ["Find an African country.", ["South Sudan"], "South Sudan"],
    ["Find a James Bond movie.", ["Goldfinger (film)"], "Goldfinger (film)"],
    ["Find a Studio Ghibli movie.", ["Nausicaä of the Valley of the Wind"], "Nausicaä of the Valley of the Wind"],
  ])("%s counts %s answers like %s", (desc, categories, title) => {
    const quest = allQuests.find((entry) => entry.desc === desc);
    expect(questMatches(quest, categories, title)).toBe(true);
  });

  it("counts every moon of Saturn, including those Wikipedia files only in their own category", () => {
    const saturn = allQuests.find((quest) => quest.desc === "Find a moon of Saturn.");
    // Big moons sit only in their own category ("Dione (moon)").
    expect(questMatches(saturn, ["Dione (moon)", "Moons with a prograde orbit"], "Dione_(moon)")).toBe(true);
    expect(questMatches(saturn, ["Titan (moon)"], "Titan (moon)")).toBe(true);
    expect(questMatches(saturn, ["Mimas"], "Mimas")).toBe(true);
    // Small moons, only in their orbital group.
    expect(questMatches(saturn, ["Norse group", "Moons with a retrograde orbit"], "S/2004 S 40")).toBe(true);
    expect(questMatches(saturn, ["Moons of Saturn"], "Enceladus")).toBe(true);
    // Moons of other planets do not count.
    expect(questMatches(saturn, ["Moons of Jupiter", "Io (moon)"], "Io (moon)")).toBe(false);
  });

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
  it("has three intro quests", () => {
    expect(questsJson.intro).toHaveLength(3);
    for (const quest of questsJson.intro) {
      expect(quest.reward).toBeGreaterThan(0);
    }
  });

  it("gives every quest a difficulty of 1 to 3 stars", () => {
    for (const quest of allQuests) {
      expect(quest.difficulty, quest.id).toBeGreaterThanOrEqual(1);
      expect(quest.difficulty, quest.id).toBeLessThanOrEqual(MAX_QUEST_DIFFICULTY);
    }
  });

  it("names only article lists that exist", () => {
    for (const quest of allQuests) {
      if (quest.articles) expect(questArticles[quest.articles], quest.id).toBeDefined();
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

  it("stay active once completed until claimed", () => {
    const done = { a: { complete: true, claimed: false, reward: 10 } };
    expect(isUnclaimedQuest(done.a)).toBe(true);
    expect(activeQuest(done)?.[0]).toBe("a");
    const claimed = claimQuest(done, "a");
    expect(claimed.a.claimed).toBe(true);
    expect(activeQuest(claimed)).toBe(null);
    expect(claimQuest(claimed, "a")).toBe(claimed);
    // Saves from before claiming count as claimed.
    expect(isUnclaimedQuest({ complete: true })).toBe(false);
  });

  it("cool down 2 minutes between quests", () => {
    expect(questCooldownMs()).toBe(QUEST_COOLDOWN_MS);
    expect(QUEST_COOLDOWN_MS).toBe(120_000);
  });

  it("cool down 3 seconds between quests until a room is bought", () => {
    expect(questCooldownMs(false)).toBe(EARLY_QUEST_COOLDOWN_MS);
    expect(EARLY_QUEST_COOLDOWN_MS).toBe(3_000);
  });

  it("reward an eighth of opened articles, rounded down to the hundred", () => {
    expect(randomQuestReward(0)).toBe(10);
    expect(randomQuestReward(79)).toBe(10);
    expect(randomQuestReward(500)).toBe(60);
    expect(randomQuestReward(799)).toBe(90);
    expect(randomQuestReward(800)).toBe(100);
    expect(randomQuestReward(12_345)).toBe(1500);
  });

  it("offer harder quests only later in the game", () => {
    const pool = questsJson.random;
    const difficulties = (opened) =>
      new Set(unlockedQuests(pool, opened).map((quest) => quest.difficulty));
    expect(difficulties(0)).toEqual(new Set([1]));
    expect(difficulties(QUEST_DIFFICULTY_UNLOCK[2])).toEqual(new Set([1, 2]));
    expect(difficulties(QUEST_DIFFICULTY_UNLOCK[3])).toEqual(new Set([1, 2, 3]));
  });

  it("pay more for harder quests, with every reward boosted by half", () => {
    expect(QUEST_REWARD_BOOST).toBe(1.5);
    const at = (difficulty) =>
      offerRandomQuest({ id: "q", difficulty }, 1600, 0).reward;
    expect(at(1)).toBe(300);
    expect(at(2)).toBe(450);
    expect(at(3)).toBe(600);
    expect(offerRandomQuest({ id: "q" }, 1600, 0).reward).toBe(300);
  });

  it("are never offered twice, and run out once all have been offered", () => {
    const pool = questsJson.random;
    let quests = {};
    for (let i = 0; i < pool.length; i++) {
      const quest = nextRandomQuest(pool, quests, 1_000_000, () => 0.5);
      expect(quests[quest.id]).toBeUndefined();
      // Lapsed quests count as offered as much as completed ones.
      quests = expireQuest({ ...quests, [quest.id]: offerRandomQuest(quest, 0, 0) }, quest.id);
    }
    expect(nextRandomQuest(pool, quests, 1_000_000)).toBe("done");
    expect(drawRandomQuest([])).toBe(null);
  });

  it("wait while the only quests left are locked", () => {
    const pool = questsJson.random;
    const easyOffered = Object.fromEntries(
      pool.filter((quest) => quest.difficulty === 1).map((quest) => [quest.id, { complete: true }]),
    );
    expect(nextRandomQuest(pool, easyOffered, 0)).toBe("wait");
    expect(nextRandomQuest(pool, easyOffered, QUEST_DIFFICULTY_UNLOCK[2]).difficulty).toBe(2);
  });

  it("fix their reward and start the clock when offered", () => {
    const quest = questsJson.random[0];
    expect(offerRandomQuest(quest, 1600, 1000)).toEqual({
      complete: false,
      quest,
      reward: 300,
      expiresAt: 1000 + QUEST_TIME_LIMIT_MS,
    });
    expect(QUEST_TIME_LIMIT_MS).toBe(300_000);
  });

  it("stay in the save, lapsed, when their time is up", () => {
    const quest = questsJson.random[0];
    const quests = { [quest.id]: offerRandomQuest(quest, 0, 0) };
    expect(expireQuest(quests, quest.id)[quest.id]).toMatchObject({
      complete: true,
      expired: true,
    });
  });
});

describe("intro quests", () => {
  const intro = questsJson.intro;

  it("are offered in order, with their own reward boosted by half", () => {
    expect(nextIntroQuest({}, intro)).toBe(intro[0]);
    const quests = { [intro[0].id]: offerQuest(intro[0], intro[0].reward, 1000) };
    expect(quests[intro[0].id]).toEqual({
      complete: false,
      quest: intro[0],
      reward: intro[0].reward * 1.5,
    });
    expect(nextIntroQuest(quests, intro)).toBe(intro[1]);
  });

  it("are untimed for the first two, timed after that", () => {
    expect(intro.map(isTimedQuest)).toEqual([false, false, true]);
    expect(questsJson.random.every(isTimedQuest)).toBe(true);
    expect(offerQuest(intro[1], intro[1].reward, 1000).expiresAt).toBeUndefined();
    expect(offerQuest(intro[2], intro[2].reward, 1000).expiresAt).toBe(
      1000 + QUEST_TIME_LIMIT_MS,
    );
  });

  it("lapse without being offered again, and the next one follows", () => {
    const quests = { [intro[0].id]: offerQuest(intro[0], intro[0].reward, 0) };
    const lapsed = expireQuest(quests, intro[0].id);
    expect(lapsed[intro[0].id]).toMatchObject({ complete: true, expired: true });
    expect(activeQuest(lapsed)).toBe(null);
    expect(nextIntroQuest(lapsed, intro)).toBe(intro[1]);
  });

  it("count as done for random quests whether completed or lapsed", () => {
    const quests = {
      [intro[0].id]: { complete: true },
      [intro[1].id]: { complete: true, expired: true },
      [intro[2].id]: { complete: true },
    };
    expect(introQuestsComplete(quests, intro)).toBe(true);
    expect(nextIntroQuest(quests, intro)).toBe(null);
  });
});

describe("timeOpenQuest", () => {
  it("gives quests from older saves a full time limit", () => {
    const quest = questsJson.random[0];
    expect(timeOpenQuest({ complete: false, quest, reward: 50, awaitingStart: true }, 10)).toEqual({
      complete: false,
      quest,
      reward: 50,
      expiresAt: 10 + QUEST_TIME_LIMIT_MS,
    });
    expect(timeOpenQuest({ complete: false, quest, reward: 50, untimed: true }, 10)).toEqual({
      complete: false,
      quest,
      reward: 50,
      expiresAt: 10 + QUEST_TIME_LIMIT_MS,
    });
    const introQuest = questsJson.intro[2];
    expect(timeOpenQuest({ complete: false, quest: introQuest }, 10)).toEqual({
      complete: false,
      quest: introQuest,
      reward: introQuest.reward,
      expiresAt: 10 + QUEST_TIME_LIMIT_MS,
    });
  });

  it("takes the clock off quests that are now untimed", () => {
    const quest = questsJson.intro[0];
    const old = { complete: false, quest: { ...quest, timed: undefined }, reward: 10, expiresAt: 5 };
    expect(timeOpenQuest(old, 10, quest)).toEqual({
      complete: false,
      quest: old.quest,
      reward: 10,
    });
    const untimed = offerQuest(quest, 10, 0);
    expect(timeOpenQuest(untimed, 10)).toBe(untimed);
  });

  it("leaves timed and finished quests alone", () => {
    const timed = { complete: false, expiresAt: 5 };
    const done = { complete: true };
    expect(timeOpenQuest(timed, 10)).toBe(timed);
    expect(timeOpenQuest(done, 10)).toBe(done);
  });
});
