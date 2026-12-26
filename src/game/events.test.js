import { describe, expect, it } from "vitest";

import eventsJson from "../events.json";
import {
  EVENT_DURATION_MS,
  claimEvent,
  drawEvent,
  eventDescription,
  eventMatches,
  eventReward,
  eventsUnlocked,
  startEvent,
} from "./events.js";
import { WISDOM_CARDS } from "../wisdomCards.js";

const byId = (id) => eventsJson.find((event) => event.id === id);

// Categories as Wikipedia gives them for a few articles (trimmed), and the
// kingdom from the article's classification box, for organisms.
const CATEGORIES = {
  Japan: ["Countries in Asia", "Countries in East Asia", "Island countries", "Member states of the United Nations"],
  Brazil: ["BRICS nations", "Countries in South America", "Member states of the United Nations"],
  Lion: ["Big cats", "Mammals described in 1758", "Mammals of South Asia", "Vulnerable animals"],
  "Bald eagle": ["Eagles", "Birds of Canada", "Birds described in 1766", "Bird taxa named by Carl Linnaeus"],
  "Honey bee": ["Bees", "Insects described in 1758", "Pollination"],
  "Komodo dragon": ["Endangered fauna of Asia", "Reptiles described in 1912", "Lizards of Indonesia"],
  Octopus: ["Octopuses", "Commercial molluscs", "Tool-using animals"],
  California: ["Contiguous United States", "States of the United States", "Western United States"],
  Oxygen: ["Chalcogens", "Chemical elements", "Diatomic nonmetals"],
  Paris: ["Capital cities in Europe", "Cities in France", "Megacities"],
  Tokyo: ["Capital cities in Asia", "Kantō region", "Megacities"],
  "French language": ["French language", "Languages of France", "Languages written in Latin script"],
  Nile: ["Nile basin", "International rivers of Africa", "Rivers of Egypt"],
  Penguin: ["Flightless birds", "Penguins", "Seabirds"],
  Ant: ["Ants", "Insects in culture", "Symbiosis"],
  Violin: ["C instruments", "Folk music instruments", "Violins"],
  Trumpet: ["Concert band instruments", "Orchestral instruments", "Trumpets"],
  Mozart: ["18th-century Austrian composers", "1756 births"],
  Zeus: ["Greek gods", "Kings of the gods"],
  Vishnu: ["Hindu gods", "Rigvedic deities"],
  Pizza: ["Italian cuisine", "Flatbread dishes", "Pizza"],
  Microscope: ["Microscopes", "Scientific instruments"],
  Bagpipes: ["Bagpipes", "Articles containing video clips"],
  Mridangam: ["Carnatic music instruments", "Hand drums", "Indian musical instruments", "Asian percussion instruments"],
  Tabla: ["Drums", "Hindustani music instruments"],
  Kalimba: ["Lamellophones", "African musical instruments"],
  Scalpel: ["Surgical instruments", "Medical knives"],
  "Organ (anatomy)": ["Organs (anatomy)"],
  "Isaac Newton": ["1643 births", "17th-century English astronomers"],
  // Animal groups and fossils, whose categories name no animal at all.
  Rodent: ["Rodents", "Extant Paleocene first appearances", "Taxa named by Thomas Edward Bowdich"],
  Squirrel: ["Squirrels", "Extant Eocene first appearances"],
  Agudotherium: ["Prehistoric cynodont genera", "Fossil taxa described in 2020"],
  // Animal topics that are not animals.
  Gestation: ["Mammalian reproduction", "Pregnancy"],
  Hunting: ["Hunting", "Working animals"],
  Fern: ["Ferns", "Extant Middle Devonian first appearances"],
  Rose: ["Rosa", "Garden plants of Asia"],
};
const ANIMALS = [
  "Lion", "Bald eagle", "Honey bee", "Komodo dragon", "Octopus", "Penguin", "Ant",
  "Rodent", "Squirrel", "Agudotherium",
];
const PLANTS = ["Fern", "Rose"];
const SAMPLES = Object.fromEntries(
  Object.entries(CATEGORIES).map(([title, categories]) => [
    title,
    {
      categories,
      kingdom: ANIMALS.includes(title) ? "Animalia" : PLANTS.includes(title) ? "Plantae" : null,
    },
  ]),
);

describe("events.json", () => {
  it("has unique ids and a subject for each event", () => {
    const ids = eventsJson.map((event) => event.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const event of eventsJson) {
      expect(event.subject).toBeTruthy();
      expect(event.plural).toBeTruthy();
      expect(
        (event.categories ?? []).length + (event.patterns ?? []).length + (event.kingdom ? 1 : 0),
      ).toBeGreaterThan(0);
      for (const pattern of event.patterns ?? []) expect(() => new RegExp(pattern)).not.toThrow();
    }
  });
});

describe("eventMatches", () => {
  const cases = {
    "event-countries": ["Japan", "Brazil"],
    "event-animals": ANIMALS,
    "event-us-states": ["California"],
    "event-elements": ["Oxygen"],
    "event-capitals": ["Paris", "Tokyo"],
    "event-languages": ["French language"],
    "event-rivers": ["Nile"],
    "event-instruments": ["Violin", "Trumpet", "Bagpipes", "Mridangam", "Tabla", "Kalimba"],
    "event-composers": ["Mozart"],
    "event-deities": ["Zeus", "Vishnu"],
  };

  for (const [id, titles] of Object.entries(cases)) {
    it(`${id} matches its own articles and nothing else`, () => {
      const event = byId(id);
      for (const [title, article] of Object.entries(SAMPLES)) {
        expect([title, eventMatches(event, article, title)]).toEqual([
          title,
          titles.includes(title),
        ]);
      }
    });
  }

  it("counts an animal by its classification box, not its categories", () => {
    const animals = byId("event-animals");
    expect(eventMatches(animals, { categories: [], kingdom: "Animalia" }, "Deer")).toBe(true);
    expect(eventMatches(animals, { categories: CATEGORIES.Lion, kingdom: null }, "Lion")).toBe(false);
  });

  it("never counts list articles", () => {
    expect(eventMatches(byId("event-countries"), SAMPLES.Japan, "List of countries")).toBe(false);
  });
});

describe("running an event", () => {
  it("pays a tenth of max Reasoning per article", () => {
    expect(eventReward(1000)).toBe(100);
    expect(eventReward(3000)).toBe(300);
    expect(eventDescription(byId("event-countries"), 100)).toBe(
      "Find Countries. Each grants 100 Reasoning.",
    );
  });

  it("lasts two minutes", () => {
    expect(startEvent(byId("event-countries"), 1000, 0).expiresAt).toBe(EVENT_DURATION_MS);
    expect(EVENT_DURATION_MS).toBe(120_000);
  });

  it("pays once per article, only for its subject, only while it runs", () => {
    let running = startEvent(byId("event-countries"), 1000, 0);
    let claim = claimEvent(running, SAMPLES.Japan, "Japan", 10);
    expect(claim.paid).toBe(100);
    running = claim.running;
    expect(running.earned).toBe(100);
    expect(claimEvent(running, SAMPLES.Japan, "Japan", 20).paid).toBe(0);
    expect(claimEvent(running, SAMPLES.Lion, "Lion", 20).paid).toBe(0);
    expect(claimEvent(running, SAMPLES.Brazil, "Brazil", EVENT_DURATION_MS).paid).toBe(0);
    expect(claimEvent(null, SAMPLES.Brazil, "Brazil", 20).paid).toBe(0);
  });

  it("avoids running the same event twice in a row", () => {
    for (let i = 0; i < 20; i++) {
      expect(drawEvent(eventsJson, eventsJson[0].id, () => i / 20).id).not.toBe(eventsJson[0].id);
    }
  });
});

describe("eventsUnlocked", () => {
  const bought = (count) =>
    Object.fromEntries(WISDOM_CARDS.slice(0, count).map((card) => [card.id, true]));

  it("waits for the 4th Reconstruction card", () => {
    expect(eventsUnlocked({})).toBe(false);
    expect(eventsUnlocked(bought(3))).toBe(false);
    expect(eventsUnlocked(bought(4))).toBe(true);
    expect(eventsUnlocked(bought(5))).toBe(true);
  });

  it("counts only Reconstruction cards", () => {
    expect(eventsUnlocked({ ...bought(3), "level-culture-2": true })).toBe(false);
  });
});
