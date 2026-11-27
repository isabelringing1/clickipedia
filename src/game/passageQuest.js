import {
  fetchCategoryParents,
  fetchCategoryParentsBatch,
} from "../util.js";

export const PASSAGE_CATEGORY_ROOTS = [
  "Bridges",
  "Doors",
  "Gates",
  "Types of gates",
  "Tunnels",
];

export const PASSAGE_ARTICLE_TITLES = [
  "Bridge",
  "Door",
  "Gate",
  "Tunnel",
  "Portal (architecture)",
  "Hallway",
];

const normalize = (value) =>
  value.replaceAll("_", " ").trim().toLocaleLowerCase("en");

const ROOTS = new Set(PASSAGE_CATEGORY_ROOTS.map(normalize));
const TITLES = new Set(PASSAGE_ARTICLE_TITLES.map(normalize));

// Wikipedia article HTML gives us only the article's direct categories.
// Follow those categories upward to recognize pages in nested subcategories
// without downloading the entire Doors/Gates/Tunnels category trees.
export async function isPassageArticle(
  title,
  categories,
  options = {},
) {
  const {
    getCategoryParents = fetchCategoryParents,
    maxDepth = 12,
    maxCategories = 500,
  } = options;
  const getCategoryParentsBatch =
    options.getCategoryParentsBatch ??
    (options.getCategoryParents ? null : fetchCategoryParentsBatch);

  if (TITLES.has(normalize(title))) {
    return true;
  }

  let frontier = [...new Set(categories)];
  const visited = new Set();
  for (
    let depth = 0;
    depth <= maxDepth && frontier.length > 0 && visited.size < maxCategories;
    depth += 1
  ) {
    const remaining = maxCategories - visited.size;
    const current = frontier.filter((category) => {
      if (visited.size >= maxCategories) return false;
      const normalized = normalize(category);
      if (visited.has(normalized)) return false;
      visited.add(normalized);
      return true;
    }).slice(0, remaining);
    if (current.some((category) => ROOTS.has(normalize(category)))) {
      return true;
    }
    if (depth === maxDepth || visited.size >= maxCategories) {
      break;
    }
    frontier = getCategoryParentsBatch
      ? await getCategoryParentsBatch(current)
      : (await Promise.all(current.map(getCategoryParents))).flat();
  }
  return false;
}
