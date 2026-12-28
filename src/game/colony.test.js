import { describe, expect, it } from "vitest";
import {
  COLONY_SIZE,
  FILL,
  FINAL_COLONY_SIZE,
  MAX_CELLS,
  anchorPeoplePerCell,
  bloomColony,
  fitColonyShape,
  nextColonyShape,
  shapeCapacity,
  resizeColony,
  relaxPeoplePerCell,
  scaledTarget,
  colonySize,
  cullColony,
  spreadColony,
  growColony,
  maxCells,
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
    expect(colonyTarget(1e4)).toBe(
      Math.round((MAX_CELLS * Math.log10(1e4 + 1)) / 10),
    );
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
      expect(off).toBeLessThanOrEqual(
        Math.max(MIN_TOLERANCE, target * TOLERANCE),
      );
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
    expect(
      liveCount(stepColony(empty, 60, weights, seeded(5))),
    ).toBeGreaterThan(0);
  });

  it("grows the board from COLONY_SIZE to FINAL_COLONY_SIZE, evenly", () => {
    expect(colonySize(0)).toBe(COLONY_SIZE);
    expect(colonySize(1)).toBe(FINAL_COLONY_SIZE);
    let last = 0;
    for (let era = 0; era <= 9; era++) {
      const size = colonySize(era / 9);
      expect(size % 2).toBe(0);
      expect(size).toBeGreaterThan(last);
      last = size;
    }
  });

  it("gives a bigger board more cells for the same Population", () => {
    expect(colonyTarget(1e6, 100)).toBeGreaterThan(colonyTarget(1e6));
    expect(colonyTarget(1e12, 100)).toBe(maxCells(100));
    expect(colonyTarget(50, 100)).toBe(50);
  });

  it("keeps a colony in the middle of a grown board", () => {
    const cells = seedColony(weights, 60, seeded(7));
    const grown = growColony(cells, COLONY_SIZE + 10);
    expect(grown).toHaveLength((COLONY_SIZE + 10) ** 2);
    expect(liveCount(grown)).toBe(liveCount(cells));
    expect(grown[5 * (COLONY_SIZE + 10) + 5]).toBe(cells[0]);
    const i = 13 * COLONY_SIZE + 21;
    expect(grown[18 * (COLONY_SIZE + 10) + 26]).toBe(cells[i]);
  });

  it("steers a grown colony toward its bigger target", () => {
    const random = seeded(11);
    let cells = growColony(seedColony(weights, 200, random), FINAL_COLONY_SIZE);
    const target = colonyTarget(1e9, FINAL_COLONY_SIZE);
    for (let i = 0; i < 40; i++)
      cells = stepColony(cells, target, weights, random);
    expect(Math.abs(liveCount(cells) - target)).toBeLessThanOrEqual(
      Math.max(MIN_TOLERANCE, target * TOLERANCE) * 1.5,
    );
  });

  it("culls a colony to its target from the outside in", () => {
    const random = seeded(3);
    let cells = seedColony(weights, 300, random);
    for (let i = 0; i < 10; i++)
      cells = stepColony(cells, 300, weights, random);
    const culled = cullColony(cells, 60, random);
    expect(liveCount(culled)).toBe(60);
    const centre = (COLONY_SIZE - 1) / 2;
    const reach = (list) => {
      let far = 0;
      list.forEach((kind, i) => {
        if (!kind) return;
        const x = i % COLONY_SIZE;
        far = Math.max(
          far,
          Math.hypot(x - centre, (i - x) / COLONY_SIZE - centre),
        );
      });
      return far;
    };
    expect(reach(culled)).toBeLessThan(reach(cells));
    // Only the living die, and keep their kinds.
    culled.forEach((kind, i) => kind && expect(kind).toBe(cells[i]));
    expect(cullColony(culled, 100, random)).toBe(culled);
    expect(liveCount(cullColony(culled, 0, random))).toBe(0);
  });

  it("blooms a colony to its target around its edge", () => {
    const random = seeded(9);
    const cells = seedColony(weights, 60, random);
    const bloomed = bloomColony(cells, 150, weights, random);
    expect(liveCount(bloomed)).toBe(150);
    // Everyone already there stays.
    cells.forEach((kind, i) => kind && expect(bloomed[i]).toBe(kind));
    expect(bloomColony(bloomed, 100, weights, random)).toBe(bloomed);
  });

  it("spreads a colony out to a reach, filling bare patches within", () => {
    const random = seeded(4);
    const centre = (COLONY_SIZE - 1) / 2;
    const distance = (i) =>
      Math.hypot(
        (i % COLONY_SIZE) - centre,
        Math.floor(i / COLONY_SIZE) - centre,
      );
    // A crowded middle, half alive.
    const cells = new Uint8Array(COLONY_SIZE * COLONY_SIZE);
    cells.forEach((_, i) => {
      if (distance(i) < 5 && i % 2 === 0) cells[i] = 1;
    });
    const spread = spreadColony(cells, 5, 15, weights, random);
    let ring = 0;
    spread.forEach((kind, i) => {
      if (!kind || cells[i]) return;
      // None past the reach, and none deep in the crowded middle (the edge jitters by up to 3).
      expect(distance(i)).toBeLessThan(15);
      expect(distance(i)).toBeGreaterThan(1.5);
      ring++;
    });
    expect(ring).toBeGreaterThan(100);
    // A bare middle stays bare, unless asked to fill holes.
    const bare = spreadColony(
      new Uint8Array(cells.length),
      10,
      15,
      weights,
      random,
    );
    expect([...bare].filter((kind, i) => kind && distance(i) < 6).length).toBe(
      0,
    );
    const empty = new Uint8Array(COLONY_SIZE * COLONY_SIZE);
    const filled = spreadColony(empty, 10, 15, weights, random, FILL, true);
    expect(
      [...filled].filter((kind, i) => kind && distance(i) < 8).length,
    ).toBeGreaterThan(20);
  });

  it("shows the Population to scale, drifting back to the board's", () => {
    const size = 100;
    const scale = anchorPeoplePerCell(1e6, size);
    const before = scaledTarget(1e6, scale);
    expect(before).toBe(colonyTarget(1e6, size));
    // A doubling doubles the cells, a halving halves them.
    expect(scaledTarget(2e6, scale)).toBe(Math.round(2e6 / scale));
    expect(Math.abs(scaledTarget(5e5, scale) - before / 2)).toBeLessThanOrEqual(
      1,
    );
    // Never past a cell a person or the limit.
    expect(scaledTarget(30, scale / 1e6)).toBe(30);
    expect(scaledTarget(1e12, scale, 6000)).toBe(6000);
    expect(scaledTarget(0, scale)).toBe(0);
    // Halfway back to the anchor in SCALE_HALF_LIFE seconds.
    const relaxed = relaxPeoplePerCell(scale, 2e6, size, 4);
    const anchor = anchorPeoplePerCell(2e6, size);
    expect(relaxed).toBeCloseTo(Math.sqrt(scale * anchor));
    expect(relaxPeoplePerCell(scale, 2e6, size, 0)).toBe(scale);
  });

  it("fits the board to the cells it shows: square, then wider", () => {
    const most = { width: 400, height: 200 };
    expect(fitColonyShape(10, most)).toEqual({
      width: COLONY_SIZE,
      height: COLONY_SIZE,
    });
    const square = fitColonyShape(2000, most);
    expect(square.width).toBe(square.height);
    expect(square.width % 2).toBe(0);
    // A colony about FILL full spans about COLONY_SPAN of the board.
    expect(square.width).toBeGreaterThan(80);
    expect(square.width).toBeLessThan(110);
    // Past the biggest square, wider and a little taller, up to the most.
    const wide = fitColonyShape(14000, most);
    expect(wide.width).toBeGreaterThan(FINAL_COLONY_SIZE);
    expect(wide.height).toBeGreaterThan(FINAL_COLONY_SIZE);
    expect(wide.width - FINAL_COLONY_SIZE).toBeGreaterThan(
      wide.height - FINAL_COLONY_SIZE,
    );
    expect(fitColonyShape(1e9, most)).toEqual(most);
    // No room past the square: it stays the biggest square.
    expect(fitColonyShape(1e9)).toEqual({
      width: FINAL_COLONY_SIZE,
      height: FINAL_COLONY_SIZE,
    });
    // Bigger at once; smaller only once far too big.
    const at = { width: 100, height: 100 };
    expect(
      nextColonyShape({ width: 60, height: 60 }, 4000, most).width,
    ).toBeGreaterThanOrEqual(fitColonyShape(4000, most).width);
    expect(nextColonyShape(at, 1500, most)).toBe(at);
    expect(
      nextColonyShape({ width: 200, height: 200 }, 500, most).width,
    ).toBeLessThan(200);
    // What the biggest board holds and still looks like Life.
    expect(shapeCapacity(100, 100)).toBe(Math.round(0.35 * Math.PI * 40 * 40));
  });

  it("resizes a colony around its middle", () => {
    const cells = seedColony(weights, 60, seeded(2));
    const big = resizeColony(cells, 60);
    expect(resizeColony(big, COLONY_SIZE)).toEqual(cells);
    const small = resizeColony(cells, 20);
    expect(small).toHaveLength(400);
    expect(small[0]).toBe(cells[10 * COLONY_SIZE + 10]);
  });

  it("blooms into a colony's gaps as well as around it", () => {
    const random = seeded(12);
    const centre = (COLONY_SIZE - 1) / 2;
    const distance = (i) =>
      Math.hypot(
        (i % COLONY_SIZE) - centre,
        Math.floor(i / COLONY_SIZE) - centre,
      );
    // A hollow ring of people, half full, nobody in the middle.
    const cells = new Uint8Array(COLONY_SIZE * COLONY_SIZE);
    cells.forEach((_, i) => {
      const d = distance(i);
      if (d >= 9 && d < 13 && random() < 0.5) cells[i] = 2;
    });
    const bloomed = bloomColony(cells, liveCount(cells) + 150, weights, random);
    let inside = 0;
    let outside = 0;
    bloomed.forEach((kind, i) => {
      if (!kind || cells[i]) return;
      if (distance(i) < 8) inside++;
      if (distance(i) >= 13) outside++;
    });
    expect(inside).toBeGreaterThan(20);
    expect(outside).toBeGreaterThan(0);
  });

  it("works on a board wider than tall", () => {
    const random = seeded(21);
    const width = 60;
    const height = 30;
    let cells = seedColony(weights, 200, random, width, height);
    expect(cells).toHaveLength(width * height);
    for (let i = 0; i < 10; i++) {
      cells = stepColony(cells, 200, weights, random, width);
    }
    expect(Math.abs(liveCount(cells) - 200)).toBeLessThanOrEqual(30);
    expect(liveCount(cullColony(cells, 50, random, width))).toBe(50);
    expect(liveCount(bloomColony(cells, 400, weights, random, width))).toBe(
      400,
    );
    // A rectangle resized keeps its middle.
    const grown = resizeColony(cells, 80, 40, width);
    expect(liveCount(grown)).toBe(liveCount(cells));
    expect(grown[5 * 80 + 10]).toBe(cells[0]);
    expect(resizeColony(grown, width, height, 80)).toEqual(cells);
  });
});
