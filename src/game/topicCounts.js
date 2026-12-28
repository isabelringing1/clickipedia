// Articles of each category opened anywhere: by hand or by Autos, in any
// room. A category room's progress is this count, so an article shared by
// several categories counts for all of them as soon as it is opened once,
// and Autos never have to open it again.
//
// Counts live in the save as { key, counts }: `counts[topicIndex]` for every
// topic bit, `key` naming the topic masks they were made from. Every newly
// opened article adds its mask. A save without counts, or with counts from
// other masks (a new topic revision), is recounted once from the opened
// articles, in the background.

import { Bitset, nextInDifference } from "../save/bitset.js";

export const TOPIC_BITS = 64;
// Shards counted between pauses that let the page render and handle input.
const SHARDS_PER_PAUSE = 32;

export function topicCountsKey(graph) {
  return graph.topicRevisionId ?? "snapshot";
}

export function emptyTopicCounts() {
  return new Array(TOPIC_BITS).fill(0);
}

export function addMask(counts, mask) {
  for (let index = 0; mask !== 0n; index += 1, mask >>= 1n) {
    if (mask & 1n) counts[index] += 1;
  }
}

export function hasTopicBit(mask, topicIndex) {
  return (mask & (1n << BigInt(topicIndex))) !== 0n;
}

export function isValidTopicCounts(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof value.key === "string" &&
    Array.isArray(value.counts) &&
    value.counts.length === TOPIC_BITS &&
    value.counts.every((count) => Number.isInteger(count) && count >= 0)
  );
}

function pause() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

// Counts the articles of `opened` (a Bitset) in each topic, reading masks
// shard by shard. Rejects with the graph's error if a shard cannot be read.
export async function countOpenedTopics(graph, opened, { yieldToPage = pause } = {}) {
  const counts = emptyTopicCounts();
  if (!graph.hasTopics) return counts;
  const none = new Bitset(opened.size);
  const shardSize = graph.topicSection.shardSize;
  let shardsSincePause = 0;
  let ordinal = nextInDifference(opened, none, 0, opened.size);
  while (ordinal !== -1) {
    const end = Math.min((Math.floor(ordinal / shardSize) + 1) * shardSize, opened.size);
    // The first read loads the shard; the rest of it comes from the cache.
    for (; ordinal !== -1 && ordinal < end; ) {
      addMask(counts, await graph.getTopicMask(ordinal));
      ordinal = nextInDifference(opened, none, ordinal + 1, end);
    }
    ordinal = nextInDifference(opened, none, end, opened.size);
    shardsSincePause += 1;
    if (shardsSincePause >= SHARDS_PER_PAUSE) {
      shardsSincePause = 0;
      await yieldToPage();
    }
  }
  return counts;
}
