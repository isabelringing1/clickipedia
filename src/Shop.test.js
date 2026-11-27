import { describe, expect, it } from "vitest";

import { cardForRoom } from "./shopCards.js";

const auto = {
  id: "auto-opener-1",
  title: "Auto Opener 1",
  category: "auto",
  desc: "Opens 1 new article every 5 seconds.",
};

describe("room shop cards", () => {
  it("omits the category name in the General room", () => {
    expect(cardForRoom(auto, "general", "General")).toMatchObject({
      title: "Auto 1",
      desc: "Opens 1 new article every 5 seconds.",
    });
  });

  it("names topic-room autos after their category", () => {
    expect(cardForRoom(auto, "geographical", "Geographical")).toMatchObject({
      title: "Geographical Auto 1",
      desc: "Opens 1 new Geographical article every 5 seconds.",
    });
  });
});
