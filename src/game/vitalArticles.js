// Vital Articles: the ten nodes of the Epiphanies screen, each understood
// for Wisdom. Each one understood multiplies by VITAL_ARTICLE_MULTIPLIER,
// compounding, how fast Autos open articles and Auto Thinkers' Reasoning.
// What each article earns (Knowledge and category currency) does not change:
// faster Autos open more of Wikipedia, and once a category runs out its
// rooms stop earning, so the late game is about Knowledge.

export const VITAL_ARTICLE_COUNT = 10;

// Wisdom asked for the next Vital Article, by how many are understood:
// 26,670 in all. Wisdom comes from civilizations on the Geneses tab, paid
// for every year each one lasts and more at each level (see wisdomPayout in
// civilization.js), and also buys Masteries (+10 Population each), so the
// prices leave room for both: the first Epiphany comes about fifteen
// minutes after Geneses opens, and the prices then climb about ×1.4, so
// the last lands a little before the last Reconstruction (see the journey
// model, tools/journey).
export const VITAL_ARTICLE_COSTS = [390, 600, 900, 1200, 1590, 2190, 3000, 3900, 5400, 7500];

// +50% each: ten of them make Autos and Auto Thinkers about 58 times
// faster, not a thousand, so the late game climbs over a few hours of play,
// not one (see the journey model, tools/journey).
export const VITAL_ARTICLE_MULTIPLIER = 1.5;

// The caption of each Vital Article: "Boost Autos +50%".
export const VITAL_ARTICLE_BOOST_TEXT = `Boost Autos +${Math.round((VITAL_ARTICLE_MULTIPLIER - 1) * 100)}%`;

export function vitalArticleCost(understoodCount) {
  return (
    VITAL_ARTICLE_COSTS[Math.max(0, understoodCount)] ??
    VITAL_ARTICLE_COSTS[VITAL_ARTICLE_COSTS.length - 1]
  );
}

export function understoodCount(understoodArticles) {
  return Object.values(understoodArticles ?? {}).filter(Boolean).length;
}

// What Autos' opening speed and Auto Thinkers' Reasoning are multiplied by.
export function productionMultiplier(understoodArticles) {
  return VITAL_ARTICLE_MULTIPLIER ** understoodCount(understoodArticles);
}
