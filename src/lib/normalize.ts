/**
 * Normalisiert einen Zahlungsempfänger für Regel-Matching und Vertragserkennung:
 * Kleinschreibung, PayPal-Präfixe entfernt, Referenznummern/lange Ziffernfolgen
 * entfernt, Satzzeichen vereinheitlicht, Whitespace kollabiert.
 */
export function normalizePayee(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^paypal\s*\*+\s*/i, "")
    .replace(/\b\d{4,}\b/g, "")
    .replace(/[.,\/#!$%^&*;:{}=\-_`~()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeKeyword(raw: string): string {
  return raw.toLowerCase().trim();
}
