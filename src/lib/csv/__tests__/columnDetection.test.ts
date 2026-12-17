import { describe, it, expect } from "vitest";
import { detectColumns } from "../columnDetection";

describe("detectColumns", () => {
  it("ignoriert die Kategorie-Spalte aus Finanzblick", () => {
    const m = detectColumns(["Buchungstag", "Empfänger", "Verwendungszweck", "Betrag", "Kategorie", "Unterkategorie"]);
    expect(m.category).toBeUndefined();
    expect(m.bookingDate).toBe("Buchungstag");
    expect(m.payee).toBe("Empfänger");
    expect(m.amount).toBe("Betrag");
  });
});
