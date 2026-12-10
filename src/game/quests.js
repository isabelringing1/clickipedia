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

// After the intro quests, quests are drawn at random, one at a time, each
// with a time limit, and a random pause between them.
export const RANDOM_QUEST_TIME_LIMIT_MS = 5 * 60 * 1000;
export const RANDOM_QUEST_MIN_DELAY_MS = 30 * 1000;
export const RANDOM_QUEST_MAX_DELAY_MS = 120 * 1000;
// Until the Rooms tab is unlocked, quests follow one another quickly.
export const EARLY_RANDOM_QUEST_DELAY_MS = 3 * 1000;

// Whether every intro quest is done, so random quests may start.
export function introQuestsComplete(quests, introQuests) {
  return introQuests.every((quest) => quests[quest.id]?.complete === true);
}

// The quest the player is working on, if any: [id, entry].
export function activeQuest(quests) {
  return Object.entries(quests).find(([, entry]) => !entry.complete) ?? null;
}

export function randomQuestDelayMs(random = Math.random, roomsUnlocked = true) {
  if (!roomsUnlocked) return EARLY_RANDOM_QUEST_DELAY_MS;
  return (
    RANDOM_QUEST_MIN_DELAY_MS +
    Math.floor(random() * (RANDOM_QUEST_MAX_DELAY_MS - RANDOM_QUEST_MIN_DELAY_MS + 1))
  );
}

// An eighth of the articles the player has opened, rounded down to the
// nearest hundred. Early on, when that is under a hundred, it rounds down to
// the nearest ten instead, and is never less than ten.
export function randomQuestReward(openedCount) {
  const eighth = Math.max(0, openedCount) / 8;
  if (eighth >= 100) return Math.floor(eighth / 100) * 100;
  return Math.max(10, Math.floor(eighth / 10) * 10);
}

// Draws a quest from the pool, avoiding the one just offered when it can.
export function drawRandomQuest(pool, lastId = null, random = Math.random) {
  const choices = pool.length > 1 ? pool.filter((quest) => quest.id !== lastId) : pool;
  return choices[Math.floor(random() * choices.length)] ?? null;
}

// A random quest's save entry. Its reward is fixed when it is offered; its
// clock waits until the player dismisses the announcement.
export function offerRandomQuest(quest, openedCount) {
  return {
    complete: false,
    quest,
    reward: randomQuestReward(openedCount),
    awaitingStart: true,
  };
}

// Starts an offered quest's clock.
export function startQuestTimer(entry, now = Date.now()) {
  const { awaitingStart: _awaitingStart, ...rest } = entry;
  return { ...rest, expiresAt: now + RANDOM_QUEST_TIME_LIMIT_MS };
}
