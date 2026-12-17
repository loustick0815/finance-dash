import { describe, it, expect } from "vitest";
import { parseAmountToCents } from "@/lib/csv/parseAmount";

describe("parseAmountToCents", () => {
  it("parst deutsches Format mit Tausenderpunkt", () => {
    expect(parseAmountToCents("1.234,56")).toBe(123456);
  });
  it("parst negative Beträge", () => {
    expect(parseAmountToCents("-45,00")).toBe(-4500);
  });
  it("parst reines Komma-Format", () => {
    expect(parseAmountToCents("12,5")).toBe(1250);
  });
  it("parst Punkt-Dezimalformat", () => {
    expect(parseAmountToCents("1234.56")).toBe(123456);
  });
  it("wirft bei leerem String", () => {
    expect(() => parseAmountToCents("")).toThrow();
  });
});
