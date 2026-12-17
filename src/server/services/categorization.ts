import { eq, sql } from "drizzle-orm";
import type { DB } from "@/server/db/client";
import { categories, categoryRules, transactions } from "@/server/db/schema";
import { normalizePayee, normalizeKeyword } from "@/lib/normalize";

export const FALLBACK_CATEGORY = "Sonstige Ausgaben";

export type CategoryRuleLike = {
  id: number;
  matchType: "EXACT_PAYEE" | "KEYWORD" | "REGEX";
  pattern: string;
  categoryId: number;
  priority: number;
};

export type CategoryMatch = { categoryId: number; matchedRuleId: number };

const MATCH_TYPE_RANK: Record<CategoryRuleLike["matchType"], number> = {
  EXACT_PAYEE: 2,
  REGEX: 1,
  KEYWORD: 0,
};

/**
 * Reine Matching-Funktion (keine DB-Zugriffe) für Unit-Tests: gegeben eine
 * Liste von Regeln und die Transaktionsdaten, ermittle die beste passende
 * Kategorie. Priorität: EXACT_PAYEE > REGEX > KEYWORD, dann rule.priority,
 * dann längstes Pattern (spezifischer gewinnt).
 */
export function matchCategory(
  rules: CategoryRuleLike[],
  payee: string,
  purpose: string
): CategoryMatch | null {
  const normalizedPayee = normalizePayee(payee);
  const haystack = `${normalizedPayee} ${normalizeKeyword(purpose)}`;

  const candidates: CategoryRuleLike[] = [];

  for (const rule of rules) {
    if (rule.matchType === "EXACT_PAYEE") {
      if (normalizedPayee === normalizeKeyword(rule.pattern)) candidates.push(rule);
    } else if (rule.matchType === "KEYWORD") {
      if (haystack.includes(normalizeKeyword(rule.pattern))) candidates.push(rule);
    } else if (rule.matchType === "REGEX") {
      try {
        if (new RegExp(rule.pattern, "i").test(haystack)) candidates.push(rule);
      } catch {
        // ungültiger regulärer Ausdruck wird ignoriert
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const rankDiff = MATCH_TYPE_RANK[b.matchType] - MATCH_TYPE_RANK[a.matchType];
    if (rankDiff !== 0) return rankDiff;
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.pattern.length - a.pattern.length;
  });

  const winner = candidates[0];
  return { categoryId: winner.categoryId, matchedRuleId: winner.id };
}

async function getFallbackCategoryId(db: DB): Promise<number> {
  const [fallback] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.name, FALLBACK_CATEGORY))
    .limit(1);
  if (!fallback) throw new Error(`Fallback-Kategorie '${FALLBACK_CATEGORY}' nicht gefunden. Seed ausführen.`);
  return fallback.id;
}

export async function categorizeTransaction(
  db: DB,
  input: { payee: string; purpose: string }
): Promise<{ categoryId: number; categoryAssignedBy: "RULE" | "FALLBACK" }> {
  const rules = await db.select().from(categoryRules);
  const match = matchCategory(rules as CategoryRuleLike[], input.payee, input.purpose);

  if (match) {
    await db
      .update(categoryRules)
      .set({ hitCount: sql`${categoryRules.hitCount} + 1`, lastMatchedAt: sql`(current_timestamp)` })
      .where(eq(categoryRules.id, match.matchedRuleId));
    return { categoryId: match.categoryId, categoryAssignedBy: "RULE" };
  }

  const fallbackId = await getFallbackCategoryId(db);
  return { categoryId: fallbackId, categoryAssignedBy: "FALLBACK" };
}

/**
 * Lernmechanismus: Nutzer kategorisiert eine Transaktion manuell um. Daraus
 * wird eine EXACT_PAYEE-Regel für den normalisierten Empfänger abgeleitet, die
 * künftige Importe automatisch korrekt einordnet.
 */
export async function applyManualCategorization(
  db: DB,
  transactionId: number,
  newCategoryId: number
) {
  const [tx] = await db
    .select({ payee: transactions.payee })
    .from(transactions)
    .where(eq(transactions.id, transactionId))
    .limit(1);
  if (!tx) throw new Error(`Transaktion ${transactionId} nicht gefunden.`);

  const pattern = normalizePayee(tx.payee);

  await db
    .update(transactions)
    .set({ categoryId: newCategoryId, categoryAssignedBy: "MANUAL" })
    .where(eq(transactions.id, transactionId));

  if (!pattern) return;

  const [existing] = await db
    .select()
    .from(categoryRules)
    .where(sql`${categoryRules.matchType} = 'EXACT_PAYEE' AND ${categoryRules.pattern} = ${pattern}`)
    .limit(1);

  if (existing) {
    await db
      .update(categoryRules)
      .set({
        categoryId: newCategoryId,
        source: "MANUAL",
        hitCount: sql`${categoryRules.hitCount} + 1`,
        lastMatchedAt: sql`(current_timestamp)`,
      })
      .where(eq(categoryRules.id, existing.id));
  } else {
    await db.insert(categoryRules).values({
      matchType: "EXACT_PAYEE",
      pattern,
      categoryId: newCategoryId,
      priority: 100,
      source: "MANUAL",
    });
  }
}
