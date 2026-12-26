import { describe, expect, it } from "vitest";
import {
  GENESIS_BUDGET,
  WIN_YEARS,
  civilizationYears,
  genesisCost,
  genesisRolePrice,
  genesisWisdom,
  isIdealRoles,
  misplacedPeople,
  reconstructionCap,
  roleFactor,
  rollIdealRoles,
} from "./lifespan.js";

const ideal = { artists: 4, diplomats: 1, anthropologists: 2, scientists: 3 };

describe("rollIdealRoles", () => {
  it("gives every role at least 1 and adds up to the budget", () => {
    for (let i = 0; i < 500; i++) expect(isIdealRoles(rollIdealRoles())).toBe(true);
  });

  it("can roll the most lopsided splits", () => {
    const rolls = (values) => {
      let i = 0;
      return () => values[i++ % values.length];
    };
    // Bars at the 3 last places: every spare person goes to the first role.
    expect(rollIdealRoles(rolls([0.99, 0.88, 0.77]))).toEqual({
      artists: 7,
      diplomats: 1,
      anthropologists: 1,
      scientists: 1,
    });
    expect(rollIdealRoles(rolls([0, 0.12, 0.23]))).toEqual({
      artists: 1,
      diplomats: 1,
      anthropologists: 1,
      scientists: 7,
    });
  });
});

describe("reconstructionCap", () => {
  it("is 10 years at 10% and doubles every 10% after", () => {
    expect(reconstructionCap(1, 10)).toBe(10);
    expect(reconstructionCap(2, 10)).toBe(20);
    expect(reconstructionCap(3, 10)).toBe(40);
    expect(reconstructionCap(9, 10)).toBe(2560);
    expect(reconstructionCap(10, 10)).toBe(5120);
    // The same by share, whatever the total.
    expect(reconstructionCap(6, 20)).toBe(40);
    expect(reconstructionCap(0, 40)).toBe(5);
  });

  it("rises with every Reconstruction between thresholds", () => {
    expect(reconstructionCap(11, 100)).toBeGreaterThan(10);
    expect(reconstructionCap(11, 100)).toBeLessThan(20);
  });
});

describe("misplacedPeople", () => {
  it("is 0 for the ideal", () => {
    expect(misplacedPeople(ideal, ideal)).toBe(0);
  });

  it("counts commoners as misplaced", () => {
    expect(misplacedPeople({ ...ideal, artists: 3 }, ideal)).toBe(1);
  });

  it("counts a person in the wrong role once", () => {
    expect(misplacedPeople({ ...ideal, artists: 3, diplomats: 2 }, ideal)).toBe(1);
  });

  it("is at most one short of the budget with anyone in a role", () => {
    expect(misplacedPeople({ diplomats: 10 }, ideal)).toBe(GENESIS_BUDGET - 1);
    expect(misplacedPeople({ scientists: 1 }, ideal)).toBe(GENESIS_BUDGET - 1);
  });
});

describe("roleFactor", () => {
  it("runs from 1 at the ideal to 0.2 at the farthest", () => {
    expect(roleFactor(ideal, ideal)).toBe(1);
    expect(roleFactor({ diplomats: 10 }, ideal)).toBeCloseTo(0.2);
    expect(roleFactor({}, ideal)).toBeCloseTo(0.2);
  });
});

describe("civilizationYears", () => {
  it("is the Reconstructions limit at the ideal", () => {
    expect(civilizationYears({ owned: 3, total: 10, roles: ideal, ideal })).toBe(40);
  });

  it("is cut by a poor split", () => {
    expect(
      civilizationYears({ owned: 3, total: 10, roles: { diplomats: 10 }, ideal }),
    ).toBe(8);
  });

  it("is never under 1 year", () => {
    expect(civilizationYears({ owned: 0, total: 10, roles: {}, ideal })).toBe(1);
  });

  it("wins with every Reconstruction and up to 2 people misplaced", () => {
    const twoOff = { ...ideal, artists: 2, diplomats: 3 };
    const threeOff = { ...ideal, artists: 1, diplomats: 4 };
    expect(civilizationYears({ owned: 10, total: 10, roles: twoOff, ideal })).toBe(
      WIN_YEARS,
    );
    expect(
      civilizationYears({ owned: 10, total: 10, roles: threeOff, ideal }),
    ).toBeLessThan(WIN_YEARS);
  });
});

describe("what a civilization costs and earns", () => {
  it("prices each person given a role at 10, whatever the limit", () => {
    expect(genesisRolePrice()).toBe(10);
  });

  it("adds up a split's price by currency", () => {
    expect(genesisCost({ artists: 3, diplomats: 0, scientists: 2 })).toEqual({
      culture: 30,
      stem: 20,
    });
  });

  it("earns a Wisdom for every year, record or not", () => {
    expect(genesisWisdom(30)).toBe(30);
    expect(genesisWisdom(0)).toBe(0);
  });
});
