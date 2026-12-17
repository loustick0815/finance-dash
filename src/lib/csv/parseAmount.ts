/**
 * Parst deutsche Betragsformate ("1.234,56", "-45,00", "1234.56") zu Cent (integer).
 * Wirft bei nicht parsbaren Werten.
 */
export function parseAmountToCents(raw: string): number {
  let value = raw.trim().replace(/\s/g, "").replace(/€/g, "");
  if (value === "") throw new Error("Leerer Betrag");

  const hasComma = value.includes(",");
  const hasDot = value.includes(".");

  if (hasComma && hasDot) {
    // Tausendertrennzeichen entfernen, Komma ist Dezimaltrennzeichen
    value = value.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    value = value.replace(",", ".");
  }
  // reines Punkt-Format (z.B. "1234.56") bleibt unverändert

  const num = Number(value);
  if (Number.isNaN(num)) throw new Error(`Betrag konnte nicht geparst werden: "${raw}"`);

  return Math.round(num * 100);
}
