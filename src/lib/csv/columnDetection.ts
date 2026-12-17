export type CsvColumnKey =
  | "bookingDate"
  | "valueDate"
  | "payee"
  | "purpose"
  | "amount"
  | "currency"
  | "account"
  | "category";

export type ColumnMapping = Partial<Record<CsvColumnKey, string>>;

/**
 * Kandidaten-Header (lowercase, ohne Leerzeichen-Normalisierung) für gängige
 * deutsche Bank- und Finanzblick-CSV-Exporte. Reihenfolge = Priorität.
 */
const CANDIDATES: Record<CsvColumnKey, string[]> = {
  bookingDate: ["buchungstag", "buchungsdatum", "datum", "date", "booking date"],
  valueDate: ["wertstellung", "valuta", "value date"],
  payee: [
    "empfänger/auftraggeber",
    "auftraggeber/empfänger",
    "empfaenger",
    "empfänger",
    "auftraggeber",
    "zahlungsempfänger",
    "beguenstigter/zahlungspflichtiger",
    "begünstigter/zahlungspflichtiger",
    "name",
    "payee",
  ],
  purpose: [
    "verwendungszweck",
    "buchungstext",
    "buchungsdetails",
    "notiz",
    "beschreibung",
    "purpose",
  ],
  amount: ["betrag", "umsatz", "amount", "betrag (eur)"],
  currency: ["währung", "waehrung", "currency"],
  account: ["konto", "kontoname", "iban", "account"],
  // Bewusst nicht automatisch erkannt: Die Kategorien aus Finanzblick/Bank werden ignoriert,
  // die Zuordnung erfolgt ausschließlich über die eigenen Regeln (und optional KI auf Knopfdruck).
  category: [],
};

function normalizeHeader(header: string): string {
  return header.trim().toLowerCase();
}

export function detectColumns(headers: string[]): ColumnMapping {
  const normalized = headers.map(normalizeHeader);
  const mapping: ColumnMapping = {};

  for (const key of Object.keys(CANDIDATES) as CsvColumnKey[]) {
    const candidates = CANDIDATES[key];
    for (const candidate of candidates) {
      const idx = normalized.indexOf(candidate);
      if (idx !== -1) {
        mapping[key] = headers[idx];
        break;
      }
    }
  }

  return mapping;
}

export const REQUIRED_COLUMNS: CsvColumnKey[] = ["bookingDate", "payee", "amount"];

export function missingRequiredColumns(mapping: ColumnMapping): CsvColumnKey[] {
  return REQUIRED_COLUMNS.filter((key) => !mapping[key]);
}

export const COLUMN_LABELS: Record<CsvColumnKey, string> = {
  bookingDate: "Buchungsdatum",
  valueDate: "Wertstellung",
  payee: "Empfänger/Auftraggeber",
  purpose: "Verwendungszweck",
  amount: "Betrag",
  currency: "Währung",
  account: "Konto",
  category: "Kategorie (Finanzblick)",
};
