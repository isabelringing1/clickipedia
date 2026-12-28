import { describe, expect, it } from "vitest";
import { formatCurrency, formatDuration, formatYear } from "./format.js";

describe("formatCurrency", () => {
  it("shows hundredths under 1,000, tenths under 10,000, whole numbers from 10,000", () => {
    expect(formatCurrency(3.456)).toBe("3.45");
    expect(formatCurrency(9.999)).toBe("9.99");
    expect(formatCurrency(3)).toBe("3.00");
    expect(formatCurrency(3.1)).toBe("3.10");
    expect(formatCurrency(0)).toBe("0.00");
    expect(formatCurrency(12.36)).toBe("12.36");
    expect(formatCurrency(10)).toBe("10.00");
    expect(formatCurrency(999.999)).toBe("999.99");
    expect(formatCurrency(1000)).toBe("1,000.0");
    expect(formatCurrency(1234.56)).toBe("1,234.5");
    expect(formatCurrency(9999.99)).toBe("9,999.9");
    expect(formatCurrency(10_000.9)).toBe("10,000");
    expect(formatCurrency(12345.67)).toBe("12,345");
  });
});

describe("formatYear", () => {
  it("writes BCE and CE, with separators only from 10,000 on", () => {
    expect(formatYear(-1_000_000)).toBe("1,000,000 BCE");
    expect(formatYear(-10_000)).toBe("10,000 BCE");
    expect(formatYear(-3500)).toBe("3500 BCE");
    expect(formatYear(820)).toBe("820 CE");
    expect(formatYear(2040)).toBe("2040 CE");
  });
});

describe("formatDuration", () => {
  it("shows hours, minutes and seconds", () => {
    expect(formatDuration(0)).toBe("0h 0m 0s");
    expect(formatDuration(65_400)).toBe("0h 1m 5s");
    expect(formatDuration((52 * 3600 + 3 * 60 + 9) * 1000)).toBe("52h 3m 9s");
    expect(formatDuration(-5)).toBe("0h 0m 0s");
  });
});
