import { describe, it, expect } from "vitest";
import { parseDateToIso } from "@/lib/csv/parseDate";

describe("parseDateToIso", () => {
  it("parst deutsches Datumsformat DD.MM.YYYY", () => {
    expect(parseDateToIso("31.12.2025")).toBe("2025-12-31");
  });
  it("parst zweistelliges Jahr", () => {
    expect(parseDateToIso("01.03.25")).toBe("2025-03-01");
  });
  it("parst ISO-Datum", () => {
    expect(parseDateToIso("2025-06-15")).toBe("2025-06-15");
  });
  it("wirft bei unbekanntem Format", () => {
    expect(() => parseDateToIso("not-a-date")).toThrow();
  });
});
