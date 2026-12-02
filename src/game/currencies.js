import topicCatalog from "../../topic-catalog.json";
import { TOPICS } from "./topics.js";

// One currency per top-level column of the topic tree. Every new article
// opened in a room under a column earns one of that column's currency.
export const CURRENCIES = [
  { id: "culture", column: "Culture", singular: "Bitcoin", plural: "Bitcoins" },
  { id: "geography", column: "Geography", singular: "Globe", plural: "Globes" },
  {
    id: "history",
    column: "History and Society",
    singular: "Coin",
    plural: "Coins",
  },
  { id: "stem", column: "STEM", singular: "Cell", plural: "Cells" },
];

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
