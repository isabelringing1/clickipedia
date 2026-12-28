import { WISDOM_CARDS } from "./wisdomCards.js";
import { eraPhrase } from "./game/civilization.js";
import eventText from "./genesisEventText.json";

// What each Reconstruction's event on the Geneses tab says (see
// civilization.js for when one happens): its description, the No and Yes
// buttons (Yes needs the Reconstruction; a blank line, "\n\n", in the
// description starts a new paragraph), optionally its own title (else
// GENESIS_EVENT_TITLE) and, optionally, a Wikipedia image shown with the
// description like an article's thumbnail (its caption may link with
// [text](url)). Keyed by the
// Reconstruction's id (see wisdomCards.js); one without an entry shows
// placeholder text. An image's `source` is the article it is from, and its
// optional `displayWidth` how wide the box shows it (see EventBox).

// The title of an event without its own.
export const GENESIS_EVENT_TITLE = "A Moment";

// The text itself is in genesisEventText.json, which the Geneses text
// editor (dev only, see GenesisEventEditor.jsx) rewrites. TEXT is that
// file's content, kept live: the editor changes it in place, so the game
// shows an edit without reloading.
export const TEXT = structuredClone(eventText);

// Called after each replaceText, so what shows the text can show it again.
const textListeners = new Set();

// Puts `next` (all of genesisEventText.json) in place of TEXT's content.
export function replaceText(next) {
  for (const key of Object.keys(TEXT)) delete TEXT[key];
  Object.assign(TEXT, structuredClone(next));
  for (const listener of textListeners) listener();
}

// Calls `listener` after each change to TEXT; returns what stops it.
export function onTextChange(listener) {
  textListeners.add(listener);
  return () => textListeners.delete(listener);
}

// Dev only: each save in the editor (event-editor.html, open in another
// tab) arrives from the dev server (see tools/event-editor/devServer.mjs).
if (import.meta.hot) {
  import.meta.hot.on("event-text:update", (next) => replaceText(next));
}

// An image as the box shows it: none without a src (the editor may leave
// one empty).
const shownImage = (image) => (image?.src ? image : null);

// The event of Reconstruction `card`: { title, desc, no, yes, image }.
export function genesisEvent(card) {
  const event = TEXT.reconstructions[card.id];
  return {
    // Left blank (as the editor may leave it), each falls back too.
    title: event?.title || GENESIS_EVENT_TITLE,
    desc: event?.desc || `[${card.title} Event Description]`,
    no: event?.no || "No",
    yes: event?.yes || `Yes [${card.title}]`,
    image: shownImage(event?.image),
  };
}

// The Reconstructions with their own event text, in timeline order (for
// Debug's preview of them).
export const writtenEventCards = () =>
  WISDOM_CARDS.filter((card) => TEXT.reconstructions[card.id]?.desc);

// What each catastrophe (see CATASTROPHES in civilization.js) says. One
// with `byEra` reads differently by era: each entry covers the eras (ids,
// see ERAS) in its `eras`, with its own desc, optional `labels` for its
// buttons (by option id) and optional image, as a Reconstruction's.
// A catastrophe's { title, desc, labels, image } in the era `eraId` (see
// ERAS): labels by option id, each one missing keeping the option's own.
// One with `variants` instead reads as one of them, whatever the era,
// picked by `roll` in [0, 1) (see withCatastrophe in civilization.js).
export function catastropheEvent(id, eraId, roll = 0) {
  const text = TEXT.catastrophes[id];
  if (!text) return { title: id, desc: "", labels: {}, image: null };
  const variant =
    text.byEra?.find((entry) => entry.eras.includes(eraId)) ??
    text.variants?.[Math.min(text.variants.length - 1, Math.floor(roll * text.variants.length))];
  return {
    title: text.title || id,
    desc: variant?.desc || text.desc,
    // A label left blank keeps the option's own.
    labels: Object.fromEntries(
      Object.entries(variant?.labels ?? {}).filter(([, label]) => label),
    ),
    image: shownImage(variant?.image),
  };
}

// Each version of the catastrophes worded by era (see byEra) or picked at
// random (see variants), for Debug's preview of them: [{ id, eraId, title,
// desc, labels, image }], eraId the first era the version covers (null for
// a random one).
export const eraCatastrophePreviews = () =>
  Object.entries(TEXT.catastrophes).flatMap(([id, text]) => [
    ...(text.byEra ?? []).map((entry) => ({
      id,
      eraId: entry.eras[0],
      ...catastropheEvent(id, entry.eras[0]),
    })),
    ...(text.variants ?? []).map((_, index) => ({
      id,
      eraId: null,
      ...catastropheEvent(id, null, (index + 0.5) / text.variants.length),
    })),
  ]);

// The Gifts' box: { title, desc, image }, on the civilization `civName`
// reaching `era` (one of ERAS). Its image is the era's in eraGifts, if any.
export function giftEvent(era, civName) {
  return {
    title: era.name,
    desc: `${civName} has entered ${eraPhrase(era)}.\n\nChoose a gift:`,
    image: shownImage(TEXT.eraGifts[era.id]),
  };
}
