import { formatNumber } from "../format.js";
import { canCompleteQuest } from "./quests.js";
import { WISDOM_CARDS } from "../wisdomCards.js";

// Events: short bursts, shown under the Quests, where every article of one
// kind ("Find Countries.") that the player reads pays Reasoning.
// Each subject is a cluster of articles that link to one another, so the
// player can go on a blitz. Reasoning from an event may go past the maximum;
// whatever is over is lost a little after the event ends.
export const EVENT_DURATION_MS = 2 * 60 * 1000;
// Events are switched off for now (the feature may be repurposed): with this
// false the game never shows the Events panel or its Start Event button.
export const EVENTS_ENABLED = false;
// How long Reasoning over the maximum lasts once the event is over.
export const EVENT_OVERFLOW_GRACE_MS = 30 * 1000;
// How long Reasoning over the maximum takes to drain back down to it.
export const EVENT_OVERFLOW_DRAIN_MS = 1500;
// Events unlock once the player has bought this many Reconstruction cards;
// the first one starts as soon as they do.
export const EVENTS_UNLOCK_RECONSTRUCTIONS = 4;

export function eventsUnlocked(purchasedItems = {}, cards = WISDOM_CARDS) {
  const bought = cards.filter((card) => purchasedItems[card.id]).length;
  return bought >= EVENTS_UNLOCK_RECONSTRUCTIONS;
}

// Events start when the player presses Start Event. The first is ready as
// soon as events unlock (or the game loads); after each one ends the button
// waits out this cooldown.
export const EVENT_COOLDOWN_MS = 5 * 60 * 1000;

// A tenth of the player's maximum Reasoning, per article.
export function eventReward(maxReasoning) {
  return Math.max(1, Math.round(maxReasoning / 10));
}

export function eventDescription(event, reward) {
  const plural = event.plural ?? `${event.subject}s`;
  return `Find ${plural}. Each grants ${formatNumber(reward)} Reasoning.`;
}

// Whether an article is one of the event's subject. `article` is what the
// page says about itself: its `categories`, and the `kingdom` from its
// "Scientific classification" box, if any. An event counts an article of its
// kingdom ("Animalia"), in one of its categories by name, or in a category
// matching one of its patterns ("^Rivers of ").
export function eventMatches(event, article, title) {
  if (!canCompleteQuest(title)) return false;
  const { categories = [], kingdom = null } = article ?? {};
  if (event.kingdom && kingdom === event.kingdom) return true;
  const names = event.categories ?? [];
  const patterns = (event.patterns ?? []).map((pattern) => new RegExp(pattern));
  return categories.some(
    (category) =>
      names.includes(category) ||
      patterns.some((pattern) => pattern.test(category)),
  );
}

// Draws an event, avoiding the one just run when it can.
export function drawEvent(pool, lastId = null, random = Math.random) {
  const choices = pool.length > 1 ? pool.filter((event) => event.id !== lastId) : pool;
  return choices[Math.floor(random() * choices.length)] ?? null;
}

// A running event: its reward is fixed when it starts.
export function startEvent(event, maxReasoning, now = Date.now()) {
  return {
    event,
    reward: eventReward(maxReasoning),
    expiresAt: now + EVENT_DURATION_MS,
    awarded: [],
    earned: 0,
  };
}

// The running event after the player reads `title`: its reward is `paid`
// when the article counts and was not already paid for in this event.
export function claimEvent(running, article, title, now = Date.now()) {
  const name = String(title ?? "").replace(/_/g, " ").trim();
  if (
    !running ||
    running.expiresAt <= now ||
    running.awarded.includes(name) ||
    !eventMatches(running.event, article, name)
  ) {
    return { running, paid: 0 };
  }
  return {
    running: {
      ...running,
      awarded: [...running.awarded, name],
      earned: running.earned + running.reward,
    },
    paid: running.reward,
  };
}
