// Vital Articles: the ten nodes of the Epiphanies screen, each understood
// for Wisdom. Each one understood raises every production rate (the
// articles Autos open, and so the Knowledge and category currencies they
// earn, and Effort's fill) by VITAL_BOOST_PER_ARTICLE, compounding.

export const VITAL_ARTICLE_COUNT = 10;

// Wisdom asked for the next Vital Article, by how many are understood:
// 10, then ×1.3 each (two significant figures), 431 in all. The
// Reconstructions timeline's rewards grow at the same pace (wisdomReward in
// wisdomCards.js), so one comes within reach about every five entries, the
// last near the end of the timeline with about a tenth to spare.
export const VITAL_ARTICLE_COSTS = [10, 13, 17, 22, 29, 37, 48, 63, 82, 110];

export const VITAL_BOOST_PER_ARTICLE = 0.1;

export function vitalArticleCost(understoodCount) {
  return (
    VITAL_ARTICLE_COSTS[Math.max(0, understoodCount)] ??
    VITAL_ARTICLE_COSTS[VITAL_ARTICLE_COSTS.length - 1]
  );
}

export function understoodCount(understoodArticles) {
  return Object.values(understoodArticles ?? {}).filter(Boolean).length;
}

// What every production rate is multiplied by.
export function productionMultiplier(understoodArticles) {
  return (1 + VITAL_BOOST_PER_ARTICLE) ** understoodCount(understoodArticles);
}
