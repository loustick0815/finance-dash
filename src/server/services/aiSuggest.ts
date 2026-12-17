import { and, eq, inArray } from "drizzle-orm";
import type { DB } from "@/server/db/client";
import { categories, transactions } from "@/server/db/schema";
import { normalizePayee } from "@/lib/normalize";

/**
 * KI-Vorschläge zur Kategorisierung – nur auf ausdrücklichen Knopfdruck.
 *
 * Datenschutz: Es werden nur Empfänger und Verwendungszweck gesendet, bereinigt
 * um IBANs, E-Mail-Adressen und lange Ziffernfolgen. Beträge, Konten und
 * Datumsangaben verlassen das System nicht; nur die Richtung (Eingang/Ausgang).
 */

export type AiCandidate = {
  key: number; // laufende Nummer im Prompt
  payee: string;
  purpose: string;
  direction: "Eingang" | "Ausgang";
  transactionIds: number[];
};

export type AiCategoryOption = { id: number; name: string; parentName: string | null };

export type AiSuggestion = {
  payeeKey: string; // normalisierter Empfänger
  payee: string;
  purposeSample: string;
  transactionIds: number[];
  categoryId: number;
  categoryName: string;
  confidence: number; // 0..1
};

export const MAX_CANDIDATES_PER_RUN = 40;

const IBAN_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,4})?\b/gi;
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const LONG_DIGITS_RE = /\d{5,}/g;

/** Entfernt IBANs, E-Mail-Adressen und lange Ziffernfolgen, kürzt auf maxLen. */
export function sanitizeText(raw: string, maxLen = 140): string {
  return raw
    .replace(IBAN_RE, " ")
    .replace(EMAIL_RE, " ")
    .replace(LONG_DIGITS_RE, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

type TxInput = { id: number; payee: string; purpose: string; amountCents: number };

/** Fasst Buchungen mit gleichem normalisierten Empfänger zusammen (ein Vorschlag je Empfänger). */
export function buildCandidates(txs: TxInput[], limit = MAX_CANDIDATES_PER_RUN): AiCandidate[] {
  const groups = new Map<string, AiCandidate & { _key: string }>();
  for (const tx of txs) {
    const norm = normalizePayee(tx.payee) || `__${tx.id}`;
    const direction = tx.amountCents >= 0 ? "Eingang" : "Ausgang";
    const gkey = `${norm}|${direction}`;
    const existing = groups.get(gkey);
    if (existing) {
      existing.transactionIds.push(tx.id);
    } else if (groups.size < limit) {
      groups.set(gkey, {
        _key: norm,
        key: groups.size + 1,
        payee: sanitizeText(tx.payee, 80),
        purpose: sanitizeText(tx.purpose),
        direction,
        transactionIds: [tx.id],
      });
    }
  }
  return [...groups.values()].map((g) => ({ key: g.key, payee: g.payee, purpose: g.purpose, direction: g.direction, transactionIds: g.transactionIds }));
}

export function buildSystemPrompt(options: AiCategoryOption[]): string {
  const list = options
    .map((c) => `${c.id}: ${c.parentName ? `${c.parentName} / ` : ""}${c.name}`)
    .join("\n");
  return [
    "Du ordnest Kontobuchungen eines deutschen Privathaushalts Kategorien zu.",
    "Wähle für jede Buchung genau eine Kategorie-ID aus der folgenden Liste. Erfinde keine IDs.",
    "Bei Richtung \"Eingang\" nur Einnahmen-Kategorien oder \"Sonstige Einnahmen\" wählen, bei \"Ausgang\" keine Einnahmen-Kategorie.",
    "Wenn du unsicher bist, nimm die passende \"Sonstige Ausgaben (… bitte pruefen)\"-Kategorie und setze eine niedrige confidence.",
    "Antworte NUR mit einem JSON-Array, ohne Markdown: [{\"key\":1,\"categoryId\":12,\"confidence\":0.8}]",
    "",
    "Kategorien (ID: Name):",
    list,
  ].join("\n");
}

export function buildUserPrompt(candidates: AiCandidate[]): string {
  return candidates
    .map((c) => `${c.key} | ${c.direction} | ${c.payee} | ${c.purpose}`)
    .join("\n");
}

/** Liest das JSON-Array aus der Modellantwort und verwirft ungültige IDs und Schlüssel. */
export function parseSuggestions(
  text: string,
  validCategoryIds: Set<number>,
  validKeys: Set<number>
): { key: number; categoryId: number; confidence: number }[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end === -1 || end < start) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const out: { key: number; categoryId: number; confidence: number }[] = [];
  const seen = new Set<number>();
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) continue;
    const { key, categoryId, confidence } = item as Record<string, unknown>;
    if (typeof key !== "number" || typeof categoryId !== "number") continue;
    if (!validKeys.has(key) || !validCategoryIds.has(categoryId) || seen.has(key)) continue;
    seen.add(key);
    const conf = typeof confidence === "number" ? Math.min(1, Math.max(0, confidence)) : 0.5;
    out.push({ key, categoryId, confidence: conf });
  }
  return out;
}

async function callClaude(system: string, user: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY ist nicht gesetzt. KI-Vorschläge sind deaktiviert.");

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-haiku-5-5",
      max_tokens: 2000,
      system,
      messages: [{ role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!response.ok) {
    throw new Error(`KI-Anfrage fehlgeschlagen (HTTP ${response.status}).`);
  }
  const data = (await response.json()) as { content?: { type: string; text?: string }[] };
  return data.content?.find((b) => b.type === "text")?.text ?? "";
}

/** Liefert Vorschläge für die übergebenen Buchungen (ohne etwas zu speichern). */
export async function suggestCategories(db: DB, transactionIds: number[]): Promise<AiSuggestion[]> {
  if (transactionIds.length === 0) return [];

  const rows = await db
    .select({
      id: transactions.id,
      payee: transactions.payee,
      purpose: transactions.purpose,
      amountCents: transactions.amountCents,
    })
    .from(transactions)
    .where(inArray(transactions.id, transactionIds.slice(0, 500)));

  const candidates = buildCandidates(rows);
  if (candidates.length === 0) return [];

  const parentRows = await db.select().from(categories);
  const byId = new Map(parentRows.map((c) => [c.id, c]));
  const options: AiCategoryOption[] = parentRows
    .filter((c) => c.parentId !== null)
    .map((c) => ({ id: c.id, name: c.name, parentName: byId.get(c.parentId!)?.name ?? null }));

  const text = await callClaude(buildSystemPrompt(options), buildUserPrompt(candidates));
  const parsed = parseSuggestions(
    text,
    new Set(options.map((o) => o.id)),
    new Set(candidates.map((c) => c.key))
  );

  const candidateByKey = new Map(candidates.map((c) => [c.key, c]));
  return parsed.map((p) => {
    const c = candidateByKey.get(p.key)!;
    return {
      payeeKey: normalizePayee(c.payee),
      payee: c.payee,
      purposeSample: c.purpose,
      transactionIds: c.transactionIds,
      categoryId: p.categoryId,
      categoryName: byId.get(p.categoryId)?.name ?? "",
      confidence: p.confidence,
    };
  });
}

/** Offene Buchungen (Fallback-Kategorie, nicht manuell bestätigt). */
export async function getOpenTransactionIds(db: DB, limit = 500): Promise<number[]> {
  const rows = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.categoryAssignedBy, "FALLBACK")))
    .limit(limit);
  return rows.map((r) => r.id);
}
