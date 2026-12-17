export type SeedChild = { name: string; color: string; fixed?: boolean };
export type SeedCategory = {
  name: string;
  color: string;
  kind: "INCOME" | "EXPENSE" | "INTERNAL";
  children: SeedChild[];
};

/**
 * Kategorienstruktur aus dem Haushaltsbuch (35 Ausgabenkategorien in
 * Oberkategorien) plus Einnahmen und interne Buchungen.
 * Oberkategorie "Versicherungen & Vorsorge" enthält die in der Excel-Auswertung
 * später ergänzte 35. Kategorie "Versicherungen".
 */
export const seedCategories: SeedCategory[] = [
  {
    name: "Einnahmen",
    color: "#16a34a",
    kind: "INCOME",
    children: [
      { name: "Gehalt", color: "#16a34a" },
      { name: "Sonstige Einnahmen", color: "#4ade80" },
    ],
  },
  {
    name: "Interne Buchungen",
    color: "#334155",
    kind: "INTERNAL",
    children: [{ name: "Interne Buchung", color: "#334155" }],
  },
  {
    name: "Wohnen",
    color: "#6366f1",
    kind: "EXPENSE",
    children: [
      { name: "Haushalt & Lebenshalt.", color: "#6366f1" },
      { name: "Renovierung & Reparaturen", color: "#818cf8" },
      { name: "Wohnungsausstattung", color: "#a5b4fc" },
    ],
  },
  {
    name: "Auto & Mobilität",
    color: "#0ea5e9",
    kind: "EXPENSE",
    children: [
      { name: "KFZ-Reparaturen und -Zubehoer", color: "#0ea5e9" },
      { name: "Treibstoff", color: "#38bdf8" },
      { name: "Parkgebuehren", color: "#7dd3fc" },
      { name: "Oeffentliche Verkehrsmittel", color: "#0284c7" },
      { name: "Strafen", color: "#0369a1" },
    ],
  },
  {
    name: "Lebensmittel & Genuss",
    color: "#f59e0b",
    kind: "EXPENSE",
    children: [
      { name: "Nahrungsmittel & Getraenke", color: "#f59e0b" },
      { name: "Gastronomie & Hotel", color: "#fbbf24" },
    ],
  },
  {
    name: "Gesundheit & Pflege",
    color: "#84cc16",
    kind: "EXPENSE",
    children: [
      { name: "Gesundheit", color: "#84cc16" },
      { name: "Pflege & Reinigung", color: "#a3e635" },
    ],
  },
  {
    name: "Versicherungen & Vorsorge",
    color: "#14b8a6",
    kind: "EXPENSE",
    children: [{ name: "Versicherungen", color: "#14b8a6", fixed: true }],
  },
  {
    name: "Finanzen & Kredite",
    color: "#475569",
    kind: "EXPENSE",
    children: [
      { name: "Sonstige Finanzierung", color: "#475569", fixed: true },
      { name: "Barabhebung", color: "#64748b" },
    ],
  },
  {
    name: "Kinder & Bildung",
    color: "#f97316",
    kind: "EXPENSE",
    children: [
      { name: "Kinder", color: "#f97316" },
      { name: "Hobby Kinder", color: "#fb923c" },
      { name: "Ausbildung", color: "#fdba74", fixed: true },
    ],
  },
  {
    name: "Freizeit & Hobby",
    color: "#ec4899",
    kind: "EXPENSE",
    children: [
      { name: "Freizeit", color: "#ec4899" },
      { name: "Hobby", color: "#f472b6" },
      { name: "Veranstaltungen", color: "#f9a8d4" },
      { name: "Urlaub", color: "#db2777" },
      { name: "Buecher", color: "#be185d" },
    ],
  },
  {
    name: "Bekleidung",
    color: "#a855f7",
    kind: "EXPENSE",
    children: [{ name: "Bekleidung & Schuhe", color: "#a855f7" }],
  },
  {
    name: "Kommunikation & Medien",
    color: "#06b6d4",
    kind: "EXPENSE",
    children: [
      { name: "Software & digitale Abos", color: "#06b6d4", fixed: true },
      { name: "Zeitungen & sonstige Abos", color: "#22d3ee", fixed: true },
      { name: "Computer & Zubehoer", color: "#67e8f9" },
      { name: "Bueroausgaben", color: "#0891b2" },
    ],
  },
  {
    name: "Vereine & Soziales",
    color: "#e11d48",
    kind: "EXPENSE",
    children: [
      { name: "Spenden", color: "#e11d48" },
      { name: "Geschenke", color: "#fb7185" },
    ],
  },
  {
    name: "Sonstiges",
    color: "#737373",
    kind: "EXPENSE",
    children: [
      { name: "Sonstige Ausgaben", color: "#737373" },
      { name: "Sonstige Ausgaben (Online-Einkauf - bitte pruefen)", color: "#a3a3a3" },
      { name: "Sonstige Ausgaben (Privatperson - bitte pruefen)", color: "#a3a3a3" },
      { name: "Sonstige Ausgaben (Ratenkauf - bitte pruefen)", color: "#a3a3a3" },
    ],
  },
];
