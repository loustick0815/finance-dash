import { describe, it, expect } from "vitest";
import { matchCategory, type CategoryRuleLike } from "@/server/services/categorization";

const rules: CategoryRuleLike[] = [
  { id: 1, matchType: "KEYWORD", pattern: "rewe", categoryId: 10, priority: 5 },
  { id: 2, matchType: "KEYWORD", pattern: "amazon", categoryId: 11, priority: 5 },
  { id: 3, matchType: "KEYWORD", pattern: "amazon prime", categoryId: 12, priority: 5 },
  { id: 4, matchType: "EXACT_PAYEE", pattern: "netflix international", categoryId: 13, priority: 100 },
];

describe("matchCategory", () => {
  it("matched eine Keyword-Regel über Empfänger", () => {
    const match = matchCategory(rules, "REWE Markt GmbH", "Einkauf");
    expect(match?.categoryId).toBe(10);
  });

  it("bevorzugt die spezifischere (längere) Keyword-Regel", () => {
    const match = matchCategory(rules, "Amazon Prime *ABCD", "Mitgliedschaft");
    expect(match?.categoryId).toBe(12);
  });

  it("bevorzugt eine gelernte EXACT_PAYEE-Regel gegenüber Keyword-Regeln", () => {
    const match = matchCategory(rules, "Netflix International", "Streaming");
    expect(match?.categoryId).toBe(13);
  });

  it("gibt null zurück, wenn keine Regel passt", () => {
    const match = matchCategory(rules, "Unbekannter Empfänger XYZ", "");
    expect(match).toBeNull();
  });

  it("ignoriert Groß-/Kleinschreibung", () => {
    const match = matchCategory(rules, "REWE", "");
    expect(match?.categoryId).toBe(10);
  });
});
