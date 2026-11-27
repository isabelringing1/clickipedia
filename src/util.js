import { formatTitle } from "./wikiGraph/titles.js";

const formatTopic = formatTitle;

const MAX_CONCURRENT_REQUESTS = 3;
const REQUEST_START_INTERVAL_MS = 350;
const MAX_RETRIES = 4;
const MAX_ARTICLE_CACHE_ENTRIES = 50;
const MAX_PREVIEW_CACHE_ENTRIES = 100;
const CATEGORY_PREFIX = "./Category:";
const CATEGORY_API_URL = "https://en.wikipedia.org/w/api.php";
const CATEGORY_BATCH_SIZE = 50;

const foregroundRequestQueue = [];
const backgroundRequestQueue = [];
const articleContentCache = new Map();
const articlePreviewCache = new Map();
const categoryParentsCache = new Map();
let activeRequests = 0;
let nextRequestAt = 0;
let blockedUntil = 0;
let drainTimer = null;

function drainRequestQueue() {
  if (drainTimer != null) {
    clearTimeout(drainTimer);
    drainTimer = null;
  }

  if (
    (foregroundRequestQueue.length === 0 &&
      backgroundRequestQueue.length === 0) ||
    activeRequests >= MAX_CONCURRENT_REQUESTS
  ) {
    return;
  }

  const wait = Math.max(nextRequestAt, blockedUntil) - Date.now();
  if (wait > 0) {
    drainTimer = setTimeout(drainRequestQueue, wait);
    return;
  }

  const request =
    foregroundRequestQueue.shift() ?? backgroundRequestQueue.shift();
  activeRequests += 1;
  nextRequestAt = Date.now() + REQUEST_START_INTERVAL_MS;

  Promise.resolve()
    .then(request.run)
    .then(request.resolve, request.reject)
    .finally(() => {
      activeRequests -= 1;
      drainRequestQueue();
    });

  drainRequestQueue();
}

function scheduleRequest(run, priority = "foreground") {
  return new Promise((resolve, reject) => {
    const queue =
      priority === "background"
        ? backgroundRequestQueue
        : foregroundRequestQueue;
    queue.push({ run, resolve, reject });
    drainRequestQueue();
  });
}

function retryDelay(response, attempt) {
  const retryAfter = response.headers.get("Retry-After");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) {
      return seconds * 1000;
    }

    const date = Date.parse(retryAfter);
    if (!Number.isNaN(date)) {
      return Math.max(0, date - Date.now());
    }
  }

  return Math.min(5000 * 2 ** attempt, 60000);
}

async function fetchWithPolicy(url, priority = "foreground") {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const response = await scheduleRequest(() => fetch(url), priority);

    if (response.status !== 429 && response.status !== 503) {
      if (!response.ok) {
        throw new Error(`Wikimedia request failed with HTTP ${response.status}`);
      }
      return response;
    }

    const delay = retryDelay(response, attempt);
    blockedUntil = Math.max(blockedUntil, Date.now() + delay);
    drainRequestQueue();
  }

  throw new Error("Wikimedia request failed after repeated rate limits");
}

function articleUrl(topic) {
  return `https://en.wikipedia.org/api/rest_v1/page/html/${encodeURIComponent(topic)}`;
}

function articlePreviewUrl(topic) {
  return `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic)}`;
}

// Turns the href of a category marker in article HTML, such as
// "./Category:Countries_in_East_Asia#Japan", into the category's name
// ("Countries in East Asia"). Returns null for anything else.
function categoryFromHref(href) {
  if (typeof href !== "string" || !href.startsWith(CATEGORY_PREFIX)) {
    return null;
  }
  const encoded = href.slice(CATEGORY_PREFIX.length).split("#")[0];
  let name;
  try {
    name = decodeURIComponent(encoded);
  } catch {
    return null;
  }
  name = name.split("_").join(" ").trim();
  return name === "" ? null : name;
}

// Article HTML lists the page's categories as <link> elements, so quests can
// be checked from the page the player is reading without a second request.
function extractCategories(doc) {
  const categories = new Set();
  doc.querySelectorAll('link[rel~="mw:PageProp/Category"]').forEach((link) => {
    const category = categoryFromHref(link.getAttribute("href"));
    if (category !== null) {
      categories.add(category);
    }
  });
  return [...categories];
}

// Loads an article for the player to read. Which links exist, and which
// articles automation opens, come from the published link graph instead.
async function fetchWikiPage(topic) {
  const url = articleUrl(topic);

  try {
    let request = articleContentCache.get(url);
    if (request) {
      // Refresh the entry's insertion order so the least recently used article
      // is removed first.
      articleContentCache.delete(url);
      articleContentCache.set(url, request);
    } else {
      request = fetchWithPolicy(url)
        .then((response) => response.text())
        .catch((error) => {
          articleContentCache.delete(url);
          throw error;
        });
      articleContentCache.set(url, request);

      while (articleContentCache.size > MAX_ARTICLE_CACHE_ENTRIES) {
        articleContentCache.delete(articleContentCache.keys().next().value);
      }
    }

    const html = await request;
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    return { html: doc.body.innerHTML, categories: extractCategories(doc) };
  } catch (err) {
    console.error("Failed to load page:", err);
    return { html: "<p>Failed to load page.</p>", categories: [] };
  }
}

async function fetchWikiPreview(topic) {
  const url = articlePreviewUrl(topic);
  let request = articlePreviewCache.get(url);
  if (request) {
    articlePreviewCache.delete(url);
    articlePreviewCache.set(url, request);
    return request;
  }

  request = fetchWithPolicy(url)
    .then((response) => response.json())
    .then((page) => ({
      title: page.title ?? formatTopic(topic),
      extract: page.extract ?? page.description ?? "",
      thumbnail: page.thumbnail?.source ?? null,
    }))
    .catch((error) => {
      articlePreviewCache.delete(url);
      console.error("Failed to load page preview:", error);
      return null;
    });
  articlePreviewCache.set(url, request);
  while (articlePreviewCache.size > MAX_PREVIEW_CACHE_ENTRIES) {
    articlePreviewCache.delete(articlePreviewCache.keys().next().value);
  }
  return request;
}

const normalizeCategory = (category) =>
  category.replaceAll("_", " ").trim().toLocaleLowerCase("en");

function categoryBatches(categories) {
  const batches = [];
  for (let index = 0; index < categories.length; index += CATEGORY_BATCH_SIZE) {
    batches.push(categories.slice(index, index + CATEGORY_BATCH_SIZE));
  }
  return batches;
}

async function fetchCategoryParentsBatch(categories) {
  const uniqueCategories = [
    ...new Map(
      categories.map((category) => [normalizeCategory(category), category]),
    ).values(),
  ];
  const missing = uniqueCategories.filter(
    (category) => !categoryParentsCache.has(normalizeCategory(category)),
  );

  for (const batch of categoryBatches(missing)) {
    const keys = batch.map(normalizeCategory);
    const params = new URLSearchParams({
      action: "query",
      prop: "categories",
      titles: batch.map((category) => `Category:${category}`).join("|"),
      cllimit: "max",
      clshow: "!hidden",
      format: "json",
      origin: "*",
    });
    const request = fetchWithPolicy(
      `${CATEGORY_API_URL}?${params}`,
      "background",
    )
      .then((response) => response.json())
      .then((result) => {
        const parentsByCategory = new Map();
        for (const page of Object.values(result.query?.pages ?? {})) {
          const category = page?.title?.replace(/^Category:/, "");
          if (!category) continue;
          parentsByCategory.set(
            normalizeCategory(category),
            (page.categories ?? [])
              .map((entry) => entry.title?.replace(/^Category:/, ""))
              .filter(Boolean),
          );
        }
        return parentsByCategory;
      })
      .catch((error) => {
        for (const key of keys) {
          categoryParentsCache.delete(key);
        }
        console.error("Failed to load category parents:", error);
        return new Map();
      });

    batch.forEach((category, index) => {
      const key = keys[index];
      categoryParentsCache.set(
        key,
        request.then((parentsByCategory) => parentsByCategory.get(key) ?? []),
      );
    });
  }

  const parents = await Promise.all(
    uniqueCategories.map((category) =>
      categoryParentsCache.get(normalizeCategory(category)),
    ),
  );
  return parents.flat();
}

async function fetchCategoryParents(category) {
  return fetchCategoryParentsBatch([category]);
}

function evictWikiPage(topic) {
  articleContentCache.delete(articleUrl(topic));
}

export {
  formatTopic,
  fetchWikiPage,
  fetchWikiPreview,
  fetchCategoryParents,
  fetchCategoryParentsBatch,
  evictWikiPage,
  categoryFromHref,
};
