import { ERAS } from "./game/civilization.js";
import { describe, expect, it } from "vitest";
import {
  GENESIS_EVENT_TITLE,
  writtenEventCards,
  catastropheEvent,
  genesisEvent,
  giftEvent,
} from "./genesisEvents.js";
import { WISDOM_CARDS } from "./wisdomCards.js";

const card = (skill) => WISDOM_CARDS.find((entry) => entry.skill === skill);

describe("genesisEvent", () => {
  it("gives Fire and Counting their own text", () => {
    const fire = genesisEvent(card("Fire"));
    expect(fire).toMatchObject({
      title: "A brisk night",
      no: "Go to sleep cold",
      yes: "Start a fire [Fire]",
    });
    expect(fire.image.caption).toBe("A campfire made using twigs and pine cones.");
    expect(genesisEvent(card("Counting")).title).toBe("A Favor");
    expect(genesisEvent(card("Counting")).yes).toBe(
      "Tell him there’s 2 missing [Counting]",
    );
    expect(GENESIS_EVENT_TITLE).toBe("A Moment");
  });

  it("gives an event its own title when it has one", () => {
    expect(genesisEvent(card("Writing"))).toMatchObject({
      title: "Record-keeping",
      no: "Keep forgetting",
      yes: "Write them down [Writing]",
    });
    expect(genesisEvent(card("Writing")).image.caption).toBe("A cuneiform tablet.");
  });

  it("shows placeholder text for the rest", () => {
    expect(genesisEvent(card("Photography"))).toEqual({
      title: "A Moment",
      desc: "[Photography Event Description]",
      no: "No",
      yes: "Yes [Photography]",
      image: null,
    });
  });

  it("lists the written events in timeline order", () => {
    expect(writtenEventCards().map((entry) => entry.skill)).toEqual([
      "Fire",
      "Oral tradition",
      "Counting",
      "Bow and Arrow",
      "Agriculture",
      "The Wheel",
      "Writing",
      "Money",
      "Astronomy",
      "Democracy",
      "Geometry",
      "Libraries",
      "Algebra",
      "Medicine",
    ]);
  });

  it("words every catastrophe and a new era's Gifts", () => {
    for (const id of ["war", "plague", "famine", "disaster"]) {
      expect(catastropheEvent(id).desc.length).toBeGreaterThan(0);
    }
    expect(catastropheEvent("war").title).toBe("War");
    expect(catastropheEvent("disaster").title).toBe("Natural Disaster");
    const stone = giftEvent({ id: "stone", name: "Stone Age" }, "Atlantis");
    expect(stone.title).toBe("Stone Age");
    expect(stone.desc).toBe("Atlantis has entered the Stone Age.\n\nChoose a gift:");
    expect(stone.image).not.toBeNull();
    // An era without an image (one the text has none for) shows none.
    expect(giftEvent({ id: "no-such-era", name: "Nowhere" }, "Atlantis").image).toBeNull();
  });

  it("words Natural Disaster as one of its texts, picked by the roll", () => {
    const fire = catastropheEvent("disaster", "bronze", 0.2);
    expect(fire.desc).toMatch(/^Fire cascades down the hills/);
    expect(fire.labels).toEqual({ population: "Fight back", navigation: "Escape" });
    const tsunami = catastropheEvent("disaster", "modern", 0.9);
    expect(tsunami.desc).toMatch(/^The grounds shake/);
    expect(tsunami.labels.population).toBe("Protect your home");
    expect(tsunami.image.caption).toMatch(/Shimabara/);
    // A save from before rolls shows the first.
    expect(catastropheEvent("disaster", "modern").desc).toBe(fire.desc);
  });

  it("words War by era, with its own buttons and image", () => {
    const bronze = catastropheEvent("war", "bronze");
    expect(bronze.desc).toMatch(/^The city-state to the south/);
    expect(bronze.labels).toEqual({ diplomacy: "Reach an agreement", population: "Go to war" });
    expect(catastropheEvent("war", "medieval").labels.diplomacy).toBe("Beg for mercy");
    expect(catastropheEvent("war", "modern").labels.population).toBe("Send Troops");
    expect(catastropheEvent("war", "interstellar").desc).toMatch(/^The Mars Colony/);
    for (const era of ERAS) {
      expect(catastropheEvent("war", era.id).image).not.toBeNull();
    }
    expect(catastropheEvent("famine", "bronze").labels).toEqual({});
  });

  it("words Plague by era, with an image in each", () => {
    expect(catastropheEvent("plague", "renaissance").desc).toMatch(/^A fever moves/);
    expect(catastropheEvent("plague", "industrial").desc).toMatch(/^A new type of virus/);
    expect(catastropheEvent("plague", "interstellar").desc).toMatch(/^A synthetic virus/);
    for (const era of ERAS) {
      expect(catastropheEvent("plague", era.id).image).not.toBeNull();
    }
  });
});
