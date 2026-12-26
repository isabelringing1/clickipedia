import { describe, expect, it } from "vitest";
import {
  ROOM_COST_MULTIPLIER,
  ROOM_LATE_FROM,
  ROOM_LATE_MULTIPLIER,
  nextRoomCost,
} from "./autoRooms.js";

describe("room prices", () => {
  it("climb steeply, then gently from the ROOM_LATE_FROM-th room on", () => {
    expect(nextRoomCost(0)).toBe(100);
    expect(nextRoomCost(1)).toBe(100);
    for (let rooms = 2; rooms <= 64; rooms += 1) {
      const step = nextRoomCost(rooms) / nextRoomCost(rooms - 1);
      const mult = rooms <= ROOM_LATE_FROM ? ROOM_COST_MULTIPLIER : ROOM_LATE_MULTIPLIER;
      expect(step).toBeCloseTo(mult, 2);
    }
    expect(nextRoomCost(ROOM_LATE_FROM)).toBe(29_946);
    expect(nextRoomCost(63)).toBeLessThan(2_000_000);
  });
});
