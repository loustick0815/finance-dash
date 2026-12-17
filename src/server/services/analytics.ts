import { sql, and, gte, lte, isNull, eq, type SQL } from "drizzle-orm";
import type { DB } from "@/server/db/client";
import { transactions, categories, contracts } from "@/server/db/schema";

/** Interne Buchungen (z.B. Sparüberträge) zählen weder als Einnahme noch als Ausgabe. */
export const excludeInternal: SQL = sql`(${categories.kind} IS NULL OR ${categories.kind} <> 'INTERNAL')`;

export type CategoryBreakdownEntry = {
  categoryId: number | null;
  categoryName: string;
  color: string;
  totalCents: number;
};

export type MonthlySummary = {
  month: string; // "YYYY-MM"
  incomeCents: number;
  expenseCents: number;
};

export async function getCategoryBreakdown(
  db: DB,
  range: { from: string; to: string }
): Promise<CategoryBreakdownEntry[]> {
  const rows = await db
    .select({
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      color: categories.color,
      totalCents: sql<number>`sum(${transactions.amountCents})`,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(and(gte(transactions.bookingDate, range.from), lte(transactions.bookingDate, range.to), excludeInternal))
    .groupBy(transactions.categoryId);

  return rows.map((r) => ({
    categoryId: r.categoryId,
    categoryName: r.categoryName ?? "Ohne Kategorie",
    color: r.color ?? "#737373",
    totalCents: Number(r.totalCents ?? 0),
  }));
}

export async function getMonthlySummaries(
  db: DB,
  range: { from: string; to: string },
  opts: { withoutContract?: boolean } = {}
): Promise<MonthlySummary[]> {
  const rows = await db
    .select({
      month: sql<string>`strftime('%Y-%m', ${transactions.bookingDate})`,
      incomeCents: sql<number>`sum(case when ${transactions.amountCents} > 0 then ${transactions.amountCents} else 0 end)`,
      expenseCents: sql<number>`sum(case when ${transactions.amountCents} < 0 then ${transactions.amountCents} else 0 end)`,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(
      and(
        gte(transactions.bookingDate, range.from),
        lte(transactions.bookingDate, range.to),
        excludeInternal,
        opts.withoutContract ? isNull(transactions.contractId) : undefined
      )
    )
    .groupBy(sql`strftime('%Y-%m', ${transactions.bookingDate})`)
    .orderBy(sql`strftime('%Y-%m', ${transactions.bookingDate})`);

  return rows.map((r) => ({
    month: r.month,
    incomeCents: Number(r.incomeCents ?? 0),
    expenseCents: Number(r.expenseCents ?? 0),
  }));
}

export type MonthlyFinancialNeed = {
  fixedCostsCents: number; // monatsnormierte aktive Verträge
  variableAverageCents: number; // Ø variable (nicht-vertragliche) Ausgaben/Monat
  totalCents: number;
  monthsAnalyzed: number;
};

const INTERVAL_TO_MONTHS: Record<string, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  YEARLY: 12,
};

export async function getMonthlyFinancialNeed(db: DB, lookbackMonths = 6): Promise<MonthlyFinancialNeed> {
  const activeContracts = (
    await db
      .select({ contract: contracts })
      .from(contracts)
      .leftJoin(categories, eq(contracts.categoryId, categories.id))
      .where(and(eq(contracts.status, "ACTIVE"), excludeInternal))
  ).map((r) => r.contract);
  const expenseContracts = activeContracts.filter((c) => c.averageAmountCents < 0);

  const fixedCostsCents = expenseContracts.reduce((sum, c) => {
    const months = INTERVAL_TO_MONTHS[c.intervalType] ?? 1;
    return sum + Math.abs(c.averageAmountCents) / months;
  }, 0);

  const since = new Date();
  since.setMonth(since.getMonth() - lookbackMonths);
  const sinceIso = since.toISOString().slice(0, 10);
  const todayIso = new Date().toISOString().slice(0, 10);

  const [row] = await db
    .select({
      expenseCents: sql<number>`sum(case when ${transactions.amountCents} < 0 then ${transactions.amountCents} else 0 end)`,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(
      and(
        gte(transactions.bookingDate, sinceIso),
        lte(transactions.bookingDate, todayIso),
        isNull(transactions.contractId),
        excludeInternal
      )
    );

  const totalVariableExpenseCents = Math.abs(Number(row?.expenseCents ?? 0));
  const variableAverageCents = totalVariableExpenseCents / lookbackMonths;

  return {
    fixedCostsCents: Math.round(fixedCostsCents),
    variableAverageCents: Math.round(variableAverageCents),
    totalCents: Math.round(fixedCostsCents + variableAverageCents),
    monthsAnalyzed: lookbackMonths,
  };
}
