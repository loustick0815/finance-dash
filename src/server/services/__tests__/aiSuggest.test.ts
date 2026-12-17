import { describe, it, expect } from "vitest";
import { buildCandidates, parseSuggestions, sanitizeText, buildSystemPrompt } from "../aiSuggest";

describe("sanitizeText", () => {
  it("entfernt IBANs, E-Mail-Adressen und lange Ziffernfolgen", () => {
    const out = sanitizeText("Rechnung 12345678 an DE89 3704 0044 0532 0130 00 max@example.de Danke");
    expect(out).not.toMatch(/DE89/);
    expect(out).not.toMatch(/@/);
    expect(out).not.toMatch(/12345678/);
    expect(out).toContain("Danke");
  });

  it("kürzt lange Texte", () => {
    expect(sanitizeText("a".repeat(500), 50)).toHaveLength(50);
  });
});

describe("buildCandidates", () => {
  const txs = [
    { id: 1, payee: "REWE Markt 4711", purpose: "Einkauf", amountCents: -2500 },
    { id: 2, payee: "REWE Markt 4711", purpose: "Einkauf", amountCents: -1800 },
    { id: 3, payee: "Arbeitgeber GmbH", purpose: "Gehalt", amountCents: 300000 },
  ];

  it("fasst gleiche Empfänger zusammen und sendet keine Beträge", () => {
    const c = buildCandidates(txs);
    expect(c).toHaveLength(2);
    expect(c[0].transactionIds).toEqual([1, 2]);
    expect(JSON.stringify(c)).not.toMatch(/2500|1800|300000/);
  });

  it("trennt Eingang und Ausgang desselben Empfängers", () => {
    const c = buildCandidates([
      { id: 1, payee: "Max Muster", purpose: "", amountCents: -1000 },
      { id: 2, payee: "Max Muster", purpose: "", amountCents: 1000 },
    ]);
    expect(c).toHaveLength(2);
  });

  it("begrenzt die Anzahl der Kandidaten", () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ id: i, payee: `Empfaenger ${i}x`, purpose: "", amountCents: -100 }));
    expect(buildCandidates(many, 10)).toHaveLength(10);
  });
});

describe("parseSuggestions", () => {
  const cats = new Set([5, 7]);
  const keys = new Set([1, 2]);

  it("liest ein JSON-Array auch mit umgebendem Text", () => {
    const r = parseSuggestions('Hier: [{"key":1,"categoryId":5,"confidence":0.9}] fertig', cats, keys);
    expect(r).toEqual([{ key: 1, categoryId: 5, confidence: 0.9 }]);
  });

  it("verwirft erfundene Kategorie-IDs und unbekannte Schlüssel", () => {
    const r = parseSuggestions('[{"key":1,"categoryId":999},{"key":9,"categoryId":5},{"key":2,"categoryId":7}]', cats, keys);
    expect(r).toEqual([{ key: 2, categoryId: 7, confidence: 0.5 }]);
  });

  it("begrenzt confidence auf 0..1 und ignoriert doppelte Schlüssel", () => {
    const r = parseSuggestions('[{"key":1,"categoryId":5,"confidence":3},{"key":1,"categoryId":7,"confidence":0.1}]', cats, keys);
    expect(r).toEqual([{ key: 1, categoryId: 5, confidence: 1 }]);
  });

  it("liefert bei Müll ein leeres Ergebnis", () => {
    expect(parseSuggestions("kein json", cats, keys)).toEqual([]);
    expect(parseSuggestions("[kaputt", cats, keys)).toEqual([]);
  });
});

describe("buildSystemPrompt", () => {
  it("listet Kategorien mit ID", () => {
    const p = buildSystemPrompt([{ id: 12, name: "Treibstoff", parentName: "Auto & Mobilität" }]);
    expect(p).toContain("12: Auto & Mobilität / Treibstoff");
  });
});
