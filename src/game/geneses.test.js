import { describe, expect, it } from "vitest";
import { historyLines } from "./geneses.js";

describe("historyLines", () => {
  it("has a line a year up to 100, then per 10, then per 1,000", () => {
    const lines = historyLines("g".repeat(2500) + "p");
    expect(lines.slice(0, 100).every((line) => line.from === line.to)).toBe(true);
    expect(lines[100]).toEqual({ from: 101, to: 110, harvests: { g: 10, j: 0, p: 0 } });
    expect(lines[189]).toMatchObject({ from: 991, to: 1000 });
    expect(lines[190]).toMatchObject({ from: 1001, to: 2000 });
    expect(lines[191]).toMatchObject({ from: 2001, to: 2500 });
    expect(lines.at(-1)).toEqual({ from: 2501, to: 2501, end: true });
    expect(lines).toHaveLength(193);
  });

  it("counts each kind of harvest and stops at the years reached", () => {
    const harvests = "g".repeat(100) + "gpjgpgggpj" + "gg" + "p";
    const lines = historyLines(harvests, 105);
    expect(lines.at(-1)).toEqual({ from: 101, to: 105, harvests: { g: 2, j: 1, p: 2 } });
    expect(historyLines(harvests).at(-2)).toEqual({
      from: 111,
      to: 112,
      harvests: { g: 2, j: 0, p: 0 },
    });
  });
});
