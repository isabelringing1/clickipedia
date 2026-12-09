import topicCatalog from "../../topic-catalog.json";
import { TOPICS } from "./topics.js";

// One currency per top-level column of the topic tree. Every new article
// opened in a room under a column earns one of that column's currency.
// `color` is the column's background, like a Wikipedia infobox header.
// `name` is how the currency is shown (costs, balances, rates); the room
// tree keeps the column's full label.
export const CURRENCIES = [
  { id: "culture", column: "Culture", color: "#DDCEF2" },
  { id: "geography", column: "Geography", color: "#CEDFF2" },
  { id: "history", column: "History and Society", name: "H&S", color: "#F2E0CE" },
  { id: "stem", column: "STEM", color: "#CEF2E0" },
].map((currency) => ({ name: currency.column, ...currency }));

export const CURRENCY_BY_COLUMN = Object.fromEntries(
  CURRENCIES.map((currency) => [currency.column, currency]),
);

export function emptyCurrencies() {
  return Object.fromEntries(CURRENCIES.map(({ id }) => [id, 0]));
}

function leafLabels(topic) {
  if (typeof topic === "string") return [topic];
  return topic.children.flatMap(leafLabels);
}

const CURRENCY_BY_LABEL = new Map(
  TOPICS.flatMap((column) =>
    leafLabels(column).map((label) => [label, CURRENCY_BY_COLUMN[column.label].id]),
  ),
);

// The currency earned in the room for the given topic index, or null for
// the General room (and for a topic missing from the tree).
export const CURRENCY_BY_TOPIC_INDEX = topicCatalog.topics.map(
  (topic) => CURRENCY_BY_LABEL.get(topic.label) ?? null,
);

// Balances are kept to the hundredth (each article earns 0.01), rounded so
// floating-point sums stay exact for cost checks.
export function roundCurrency(value) {
  return Math.round(value * 100) / 100;
}
