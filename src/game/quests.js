import questArticles from "../questArticles.json";

// A quest asks for one thing ("Find a Roman God."), so a list article never
// completes it, even though Wikipedia files "List of Roman deities" under
// "Roman gods" too.
export function canCompleteQuest(title) {
  return !/^lists? of\b/i.test(
    String(title ?? "")
      .replace(/_/g, " ")
      .trim(),
  );
}

// Likewise the article a category is about ("Greek alphabet" in "Greek
// letters") never completes that category's quest. Wikipedia sorts such
// articles to the top of the category with a sort key of " " (the main
// article) or "*" (other overviews), which shows in the category link's href
// as "./Category:Greek_letters#%20".
export function isCategoryOverviewHref(href) {
  const hash = String(href ?? "").indexOf("#");
  if (hash === -1) return false;
  let sortKey;
  try {
    sortKey = decodeURIComponent(href.slice(hash + 1));
  } catch {
    return false;
  }
  return sortKey.trim() === "" || sortKey.trimStart().startsWith("*");
}

// Whether reading an article completes a quest: the article is in one of the
// quest's categories (one name or a list of them), or is named on the
// Wikipedia list the quest's "articles" points at ("List of condiments"), so
// everything that list counts as a condiment does too. The titles come from
// src/questArticles.json.
export function questMatches(quest, categories, title, articles = questArticles) {
  const questCategories = [quest.category ?? []].flat();
  if (questCategories.some((category) => categories.includes(category))) {
    return true;
  }
  const listed = quest.articles ? articles[quest.articles] : null;
  if (!listed) return false;
  const name = String(title ?? "").replace(/_/g, " ").trim();
  return listed.includes(name);
}

// Quests come one at a time, when the player presses Start Quest: the intro
// quests in order, then quests drawn at random. A quest has a time limit from
// the moment it is offered, unless its entry in quests.json says "timed":
// false (the first two); one that lapses is gone. After a quest ends the
// button waits out a cooldown. No quest is offered twice, so once every quest
// has been offered there are no more.
export const QUEST_TIME_LIMIT_MS = 5 * 60 * 1000;

export function isTimedQuest(quest) {
  return quest?.timed !== false;
}
// The cooldown on Start Quest after a quest ends.
export const QUEST_COOLDOWN_MS = 2 * 60 * 1000;
// Until the player buys their first room, quests follow one another quickly.
export const EARLY_QUEST_COOLDOWN_MS = 3 * 1000;

// Whether every intro quest has been offered and finished (completed or
// lapsed), so random quests may start.
export function introQuestsComplete(quests, introQuests) {
  return introQuests.every((quest) => quests[quest.id]?.complete === true);
}

// The intro quest to offer next: the first one not yet offered.
export function nextIntroQuest(quests, introQuests) {
  return introQuests.find((quest) => !quests[quest.id]) ?? null;
}

// A completed quest whose reward the player has not claimed yet. Its card
// stays up with a Claim button. Saves from before claiming have no
// "claimed" field and count as claimed.
export function isUnclaimedQuest(entry) {
  return Boolean(entry?.complete && !entry.expired && entry.claimed === false);
}

// The quest the player is working on, or has completed but not claimed, if
// any: [id, entry]. No new quest starts until it is claimed.
export function activeQuest(quests) {
  return (
    Object.entries(quests).find(
      ([, entry]) => !entry.complete || isUnclaimedQuest(entry),
    ) ?? null
  );
}

// The quests once a completed quest's reward is claimed.
export function claimQuest(quests, id) {
  const entry = quests[id];
  if (!isUnclaimedQuest(entry)) return quests;
  return { ...quests, [id]: { ...entry, claimed: true } };
}

// The cooldown on Start Quest after a quest ends: short until the player has
// bought a room.
export function questCooldownMs(roomBought = true) {
  return roomBought ? QUEST_COOLDOWN_MS : EARLY_QUEST_COOLDOWN_MS;
}

// An eighth of the articles the player has opened, rounded down to the
// nearest hundred. Early on, when that is under a hundred, it rounds down to
// the nearest ten instead, and is never less than ten.
export function randomQuestReward(openedCount) {
  const eighth = Math.max(0, openedCount) / 8;
  if (eighth >= 100) return Math.floor(eighth / 100) * 100;
  return Math.max(10, Math.floor(eighth / 10) * 10);
}

// Each random quest has a difficulty of 1 (easy) to 3 (hard), shown as stars.
// Harder quests join the pool once the player has opened enough articles, and
// pay more: the reward for articles opened, times the difficulty's multiplier.
export const MAX_QUEST_DIFFICULTY = 3;
export const QUEST_DIFFICULTY_UNLOCK = { 1: 0, 2: 200, 3: 1000 };
export const QUEST_DIFFICULTY_REWARD_MULTIPLIER = { 1: 1, 2: 1.5, 3: 2 };

export function questDifficulty(quest) {
  return quest?.difficulty ?? 1;
}

// The random quests the player can be offered at this many opened articles.
export function unlockedQuests(pool, openedCount) {
  return pool.filter(
    (quest) => openedCount >= (QUEST_DIFFICULTY_UNLOCK[questDifficulty(quest)] ?? 0),
  );
}

// The quests in the pool not yet offered: an offered quest stays in the save,
// completed or lapsed, so it never comes back.
export function unofferedQuests(pool, quests) {
  return pool.filter((quest) => !quests[quest.id]);
}

// What comes next among the random quests: one to offer now, "wait" while
// the only ones left need more articles opened, or "done" once every random
// quest has been offered.
export function nextRandomQuest(pool, quests, openedCount, random = Math.random) {
  const left = unofferedQuests(pool, quests);
  if (left.length === 0) return "done";
  return drawRandomQuest(unlockedQuests(left, openedCount), random) ?? "wait";
}

// Draws a quest from the pool at random.
export function drawRandomQuest(pool, random = Math.random) {
  return pool[Math.floor(random() * pool.length)] ?? null;
}

// Every quest pays this much more Knowledge than its base reward (the intro
// quest's own reward, or the random quest's reward for articles opened and
// difficulty).
export const QUEST_REWARD_BOOST = 1.5;

// An offered quest's save entry; its reward (the base reward with the boost,
// rounded) is fixed and, for a timed quest, its clock starts now.
export function offerQuest(quest, baseReward, now = Date.now()) {
  const reward = Math.round(baseReward * QUEST_REWARD_BOOST);
  const entry = { complete: false, quest, reward };
  return isTimedQuest(quest) ? { ...entry, expiresAt: now + QUEST_TIME_LIMIT_MS } : entry;
}

// A random quest pays according to how far the player has read, more for a
// harder quest.
export function offerRandomQuest(quest, openedCount, now = Date.now()) {
  const multiplier = QUEST_DIFFICULTY_REWARD_MULTIPLIER[questDifficulty(quest)] ?? 1;
  return offerQuest(quest, randomQuestReward(openedCount) * multiplier, now);
}

// The quests once a quest's time is up: it stays in the save, marked lapsed,
// so it is not offered again.
export function expireQuest(quests, id) {
  const entry = quests[id];
  if (!entry || entry.complete) return quests;
  return { ...quests, [id]: { ...entry, complete: true, expired: true } };
}

// Brings an older save's open quest onto the current rules. `quest` is its
// latest definition. A timed quest still waiting on its announcement, offered
// untimed, or from before quests were timed gets a full time limit from now;
// an untimed one loses any clock it was given.
export function timeOpenQuest(entry, now = Date.now(), quest = entry.quest) {
  if (entry.complete) return entry;
  const timed = isTimedQuest(quest);
  if (timed && typeof entry.expiresAt === "number") return entry;
  if (
    !timed &&
    entry.expiresAt === undefined &&
    !("awaitingStart" in entry) &&
    !("untimed" in entry)
  ) {
    return entry;
  }
  const {
    awaitingStart: _awaiting,
    untimed: _untimed,
    expiresAt: _expiresAt,
    ...rest
  } = entry;
  const brought = { ...rest, reward: rest.reward ?? rest.quest?.reward ?? 0 };
  return timed ? { ...brought, expiresAt: now + QUEST_TIME_LIMIT_MS } : brought;
}
