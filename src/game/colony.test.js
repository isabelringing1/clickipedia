import { describe, expect, it } from "vitest";
import {
  COLONY_SIZE,
  MAX_CELLS,
  MIN_TOLERANCE,
  TOLERANCE,
  colonyTarget,
  liveCount,
  seedColony,
  stepColony,
} from "./colony.js";

// A repeatable random() (mulberry32).
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const weights = [0, 3, 0, 2, 5];

const kindsOf = (cells) => new Set([...cells].filter(Boolean));

describe("colony", () => {
  it("maps the Population's order of magnitude to a target within the board", () => {
    expect(colonyTarget(-4)).toBe(0);
    expect(colonyTarget(0.5)).toBe(0);
    expect(colonyTarget(1)).toBeGreaterThan(0);
    expect(colonyTarget(10)).toBe(10);
    expect(colonyTarget(100)).toBe(100);
    expect(colonyTarget(1e4)).toBe(Math.round((MAX_CELLS * Math.log10(1e4 + 1)) / 10));
    expect(colonyTarget(1e5)).toBeGreaterThan(colonyTarget(1e4));
    expect(colonyTarget(1e12)).toBe(MAX_CELLS);
  });

  it("keeps a cell a person exactly while the colony is small", () => {
    const random = seeded(3);
    let cells = seedColony(weights, 10, random);
    for (let i = 0; i < 50; i++) {
      cells = stepColony(cells, 10, weights, random);
      expect(liveCount(cells)).toBe(10);
    }
  });

  it("seeds a blob of the target size in the kinds given", () => {
    const cells = seedColony(weights, 60, seeded(1));
    expect(cells).toHaveLength(COLONY_SIZE * COLONY_SIZE);
    expect(liveCount(cells)).toBe(60);
    expect([...kindsOf(cells)].sort()).toEqual([2, 4, 5]);
  });

  it("follows the target as it rises and falls", () => {
    const random = seeded(2);
    let cells = seedColony(weights, 60, random);
    // Within the band Life plays free, so it is the average that follows.
    for (const target of [60, 240, 30]) {
      let off = 0;
      for (let i = 0; i < 60; i++) {
        cells = stepColony(cells, target, weights, random);
        if (i >= 30) off += Math.abs(liveCount(cells) - target) / 30;
      }
      expect(off).toBeLessThanOrEqual(Math.max(MIN_TOLERANCE, target * TOLERANCE));
    }
  });

  it("keeps to the skills given out, in about their mix", () => {
    const random = seeded(3);
    let cells = seedColony(weights, 80, random);
    const seen = [0, 0, 0, 0, 0];
    for (let i = 0; i < 300; i++) {
      cells = stepColony(cells, 120, weights, random);
      for (const kind of cells) if (kind) seen[kind - 1]++;
    }
    expect(seen[0]).toBe(0);
    expect(seen[2]).toBe(0);
    // Every skill given out holds its own over time.
    const total = seen.reduce((sum, count) => sum + count, 0);
    for (const k of [1, 3, 4]) expect(seen[k] / total).toBeGreaterThan(0.1);
  });

  it("drains away when the target is 0", () => {
    const random = seeded(4);
    let cells = seedColony(weights, 200, random);
    for (let i = 0; i < 30; i++) cells = stepColony(cells, 0, weights, random);
    expect(liveCount(cells)).toBe(0);
  });

  it("reseeds a colony Life wiped out while it should be alive", () => {
    const empty = new Uint8Array(COLONY_SIZE * COLONY_SIZE);
    expect(liveCount(stepColony(empty, 60, weights, seeded(5)))).toBeGreaterThan(0);
  });
});
