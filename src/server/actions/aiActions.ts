"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/server/db/client";
import { categories, transactions } from "@/server/db/schema";
import { requireSession } from "@/server/auth/session";
import { getOpenTransactionIds, suggestCategories, type AiSuggestion } from "@/server/services/aiSuggest";
import { applyManualCategorization } from "@/server/services/categorization";

export type SuggestResult = { suggestions: AiSuggestion[]; openCount: number; error?: string };

/** Fragt die KI nach Vorschlägen für offene Buchungen – nur auf Knopfdruck, speichert nichts. */
export async function suggestCategoriesAction(): Promise<SuggestResult> {
  await requireSession();
  try {
    const ids = await getOpenTransactionIds(db);
    const suggestions = await suggestCategories(db, ids);
    return { suggestions, openCount: ids.length };
  } catch (err) {
    return { suggestions: [], openCount: 0, error: err instanceof Error ? err.message : "Unbekannter Fehler bei der KI-Anfrage." };
  }
}

export type AcceptItem = { transactionIds: number[]; categoryId: number };

/**
 * Übernimmt bestätigte Vorschläge. Die erste Buchung legt über den bestehenden
 * Lernmechanismus die Empfänger-Regel an; die übrigen Buchungen des Empfängers
 * werden direkt mitgezogen. Künftige Importe laufen dann ohne KI über die Regel.
 */
export async function acceptSuggestionsAction(items: AcceptItem[]): Promise<{ applied: number }> {
  await requireSession();

  const categoryIds = [...new Set(items.map((i) => i.categoryId))];
  const valid = categoryIds.length
    ? await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(inArray(categories.id, categoryIds), isNotNull(categories.parentId)))
    : [];
  const validIds = new Set(valid.map((v) => v.id));

  let applied = 0;
  for (const item of items) {
    if (!validIds.has(item.categoryId) || item.transactionIds.length === 0) continue;
    const [first, ...rest] = item.transactionIds;
    await applyManualCategorization(db, first, item.categoryId);
    if (rest.length > 0) {
      await db
        .update(transactions)
        .set({ categoryId: item.categoryId, categoryAssignedBy: "RULE" })
        .where(and(inArray(transactions.id, rest), eq(transactions.categoryAssignedBy, "FALLBACK")));
    }
    applied += item.transactionIds.length;
  }

  revalidatePath("/transactions");
  revalidatePath("/");
  revalidatePath("/contracts");
  return { applied };
}
