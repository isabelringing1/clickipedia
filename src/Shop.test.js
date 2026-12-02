import { describe, expect, it } from "vitest";

import {
  autoCard,
  cardForRoom,
  nextAutoCard,
  romanNumeral,
} from "./shopCards.js";

const auto = {
  id: "auto-opener-1",
  title: "Auto Opener 1",
  category: "auto",
  desc: "Opens 1 new article every 5 seconds.",
};

describe("room shop cards", () => {
  it("omits the category name in the General room", () => {
    expect(cardForRoom(auto, "general", "General")).toMatchObject({
      title: "Auto I",
      desc: "Opens 1 new article every 5 seconds.",
    });
  });

  it("names topic-room autos after their category", () => {
    expect(cardForRoom(auto, "geographical", "Geographical")).toMatchObject({
      title: "Geographical Auto I",
      desc: "Opens 1 new Geographical article every 5 seconds.",
    });
  });

  it("finds the next Auto in a room's purchase chain", () => {
    expect(nextAutoCard({})?.id).toBe("auto-opener-1");
    expect(nextAutoCard({ "auto-opener-1": true })?.id).toBe(
      "auto-opener-2",
    );
  });

  it("continues generating Autos without a level cap", () => {
    const purchased = Object.fromEntries(
      Array.from({ length: 26 }, (_, index) => [
        `auto-opener-${index + 1}`,
        true,
      ]),
    );
    expect(nextAutoCard(purchased)).toMatchObject({
      id: "auto-opener-27",
      title: "Auto XXVII",
      prev: "auto-opener-26",
      cost: 8272,
    });
  });

  it("describes what an Auto does", () => {
    expect(autoCard(3).desc).toBe("Opens 1 article every 5 seconds.");
  });

  it("calculates every Auto price from its level", () => {
    expect(autoCard(1).cost).toBe(25);
    expect(autoCard(10).cost).toBe(
      Math.round(25 * 1.25 ** 9),
    );
  });

  it("uses Roman numerals for Auto names", () => {
    expect([1, 4, 9, 27, 49].map(romanNumeral)).toEqual([
      "I",
      "IV",
      "IX",
      "XXVII",
      "XLIX",
    ]);
  });
});
