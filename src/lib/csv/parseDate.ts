/**
 * Parst deutsche Datumsformate ("31.12.2025", "31.12.25") sowie ISO-Daten
 * ("2025-12-31") zu einem ISO-Datum "YYYY-MM-DD".
 */
export function parseDateToIso(raw: string): string {
  const value = raw.trim();

  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m}-${d}`;
  }

  const deMatch = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (deMatch) {
    const [, d, m, yRaw] = deMatch;
    const year = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${year.padStart(4, "0")}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  throw new Error(`Datum konnte nicht geparst werden: "${raw}"`);
}
