import { eq, and, ne } from "drizzle-orm";
import { differenceInCalendarDays, addDays } from "date-fns";
import type { DB } from "@/server/db/client";
import { transactions, contracts } from "@/server/db/schema";
import { normalizePayee } from "@/lib/normalize";

type TxLike = {
  id: number;
  payee: string;
  amountCents: number;
  bookingDate: string;
  categoryId: number | null;
};

export type IntervalType = "MONTHLY" | "QUARTERLY" | "YEARLY" | "IRREGULAR";

export type DetectedContract = {
  normalizedPayeeKey: string;
  name: string;
  categoryId: number | null;
  averageAmountCents: number;
  amountToleranceCents: number;
  intervalType: IntervalType;
  lastTransactionDate: string;
  nextExpectedDate: string;
  confidenceScore: number;
  transactionIds: number[];
};

const INTERVAL_BOUNDS: { type: IntervalType; minDays: number; maxDays: number; minOccurrences: number }[] = [
  { type: "MONTHLY", minDays: 27, maxDays: 32, minOccurrences: 3 },
  { type: "QUARTERLY", minDays: 85, maxDays: 96, minOccurrences: 3 },
  { type: "YEARLY", minDays: 350, maxDays: 380, minOccurrences: 2 },
];

function median(nums: number[]): number {
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

function amountsCompatible(a: number, b: number, medianAbs: number): boolean {
  const tolerance = Math.max(medianAbs * 0.1, 100); // 10% oder mind. 1 EUR
  return Math.abs(Math.abs(a) - Math.abs(b)) <= tolerance;
}

/**
 * Reine Erkennungsfunktion (keine DB-Zugriffe) für Unit-Tests: gruppiert
 * Transaktionen nach normalisiertem Empfänger + Betrags-Toleranzband und
 * klassifiziert das Zahlungsintervall.
 */
export function detectContractsFromTransactions(txs: TxLike[]): DetectedContract[] {
  const groups = new Map<string, TxLike[]>();

  for (const tx of txs) {
    const key = normalizePayee(tx.payee);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(tx);
  }

  const results: DetectedContract[] = [];

  for (const [key, groupTxs] of groups) {
    if (groupTxs.length < 2) continue;

    const amounts = groupTxs.map((t) => Math.abs(t.amountCents));
    const medAmount = median(amounts);

    const sameAmountGroup = groupTxs.filter((t) => amountsCompatible(t.amountCents, medAmount, medAmount));
    if (sameAmountGroup.length < 2) continue;

    const sorted = [...sameAmountGroup].sort((a, b) => a.bookingDate.localeCompare(b.bookingDate));
    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      intervals.push(differenceInCalendarDays(new Date(sorted[i].bookingDate), new Date(sorted[i - 1].bookingDate)));
    }
    if (intervals.length === 0) continue;

    const medInterval = median(intervals);
    const matchedBound = INTERVAL_BOUNDS.find(
      (b) => medInterval >= b.minDays && medInterval <= b.maxDays && sorted.length >= b.minOccurrences
    );

    const intervalType: IntervalType = matchedBound?.type ?? "IRREGULAR";
    if (intervalType === "IRREGULAR") continue; // zu unregelmäßig, kein Vertrag

    const deviations = intervals.map((i) => Math.abs(i - medInterval));
    const avgDeviation = deviations.reduce((s, d) => s + d, 0) / deviations.length;
    const confidenceScore = Math.max(0, Math.round(100 - avgDeviation * 3));

    const last = sorted[sorted.length - 1];
    const nextExpectedDate = addDays(new Date(last.bookingDate), medInterval).toISOString().slice(0, 10);
    const signedAmounts = sorted.map((t) => t.amountCents);
    const averageAmountCents = median(signedAmounts); // behält das Vorzeichen (Einnahme vs. Ausgabe) bei

    results.push({
      normalizedPayeeKey: key,
      name: last.payee.trim() || key,
      categoryId: last.categoryId,
      averageAmountCents,
      amountToleranceCents: Math.max(Math.round(medAmount * 0.1), 100),
      intervalType,
      lastTransactionDate: last.bookingDate,
      nextExpectedDate,
      confidenceScore,
      transactionIds: sorted.map((t) => t.id),
    });
  }

  return results;
}

/**
 * Führt die Vertragserkennung über alle Transaktionen in der DB aus, legt
 * neue erkannte Verträge an (bzw. aktualisiert bestehende ACTIVE-Verträge)
 * und verknüpft Transaktionen mit ihrem Vertrag. Wird nach jedem Import
 * aufgerufen.
 */
export async function detectAndPersistContracts(db: DB): Promise<number> {
  const allTxs = await db
    .select({
      id: transactions.id,
      payee: transactions.payee,
      amountCents: transactions.amountCents,
      bookingDate: transactions.bookingDate,
      categoryId: transactions.categoryId,
    })
    .from(transactions)
    .where(ne(transactions.amountCents, 0));

  const detected = detectContractsFromTransactions(allTxs);

  for (const d of detected) {
    const [existing] = await db
      .select()
      .from(contracts)
      .where(and(eq(contracts.normalizedPayeeKey, d.normalizedPayeeKey), eq(contracts.status, "ACTIVE")))
      .limit(1);

    let contractId: number;
    if (existing) {
      await db
        .update(contracts)
        .set({
          averageAmountCents: d.averageAmountCents,
          amountToleranceCents: d.amountToleranceCents,
          intervalType: d.intervalType,
          lastTransactionDate: d.lastTransactionDate,
          nextExpectedDate: d.nextExpectedDate,
          confidenceScore: d.confidenceScore,
        })
        .where(eq(contracts.id, existing.id));
      contractId = existing.id;
    } else {
      const [inserted] = await db
        .insert(contracts)
        .values({
          name: d.name,
          categoryId: d.categoryId,
          normalizedPayeeKey: d.normalizedPayeeKey,
          averageAmountCents: d.averageAmountCents,
          amountToleranceCents: d.amountToleranceCents,
          intervalType: d.intervalType,
          lastTransactionDate: d.lastTransactionDate,
          nextExpectedDate: d.nextExpectedDate,
          confidenceScore: d.confidenceScore,
        })
        .returning();
      contractId = inserted.id;
    }

    for (const txId of d.transactionIds) {
      await db.update(transactions).set({ contractId }).where(eq(transactions.id, txId));
    }
  }

  return detected.length;
}
