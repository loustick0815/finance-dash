import { and, eq } from "drizzle-orm";
import { addMonths, endOfMonth, format, startOfMonth, subMonths } from "date-fns";
import type { DB } from "@/server/db/client";
import { contracts, categories } from "@/server/db/schema";
import { getMonthlySummaries, excludeInternal } from "@/server/services/analytics";

export type ForecastMonth = {
  month: string; // "YYYY-MM"
  incomeFixedCents: number;
  incomeVariableCents: number;
  incomeCents: number;
  fixedCostsCents: number;
  variableCents: number;
  expenseCents: number;
  netCents: number;
  cumulativeNetCents: number;
};

export type UpcomingContractPayment = {
  contractId: number;
  name: string;
  amountCents: number;
  dueDate: string;
};

const INTERVAL_TO_MONTHS: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

/** Lineare Trendfortschreibung: Vergleich der letzten mit den vorherigen Monaten. */
export function projectVariableTrend(monthlyAbs: number[], horizonMonths: number): number[] {
  if (monthlyAbs.length === 0) return new Array(horizonMonths).fill(0);

  const half = Math.max(1, Math.floor(monthlyAbs.length / 2));
  const recent = monthlyAbs.slice(-half);
  const older = monthlyAbs.slice(0, monthlyAbs.length - half);

  const avg = (arr: number[]) => (arr.length ? arr.reduce((s, n) => s + n, 0) / arr.length : recent[0] ?? 0);
  const recentAvg = avg(recent);
  const olderAvg = avg(older.length ? older : recent);
  const trendPerMonth = (recentAvg - olderAvg) / half;

  const projected: number[] = [];
  for (let i = 1; i <= horizonMonths; i++) {
    projected.push(Math.max(0, Math.round(recentAvg + trendPerMonth * i)));
  }
  return projected;
}

/** Mittelwert ohne Trend – für variable Einnahmen (Trendfortschreibung wäre dort zu spekulativ). */
export function projectFlatAverage(monthlyAbs: number[], horizonMonths: number): number[] {
  const avg = monthlyAbs.length ? monthlyAbs.reduce((s, n) => s + n, 0) / monthlyAbs.length : 0;
  return new Array(horizonMonths).fill(Math.round(avg));
}

export type CashflowInput = {
  /** Monatsnormierte Fixeinnahmen/-ausgaben aus aktiven Verträgen (jeweils positiv). */
  fixedIncomeCents: number;
  fixedExpenseCents: number;
  /** Historische Monatssummen der Buchungen ohne Vertragszuordnung (jeweils positiv). */
  variableIncomeHistory: number[];
  variableExpenseHistory: number[];
  startMonth: Date;
  horizonMonths: number;
};

/** Reine Funktion (ohne DB) für Tests: erzeugt den Monatsverlauf mit Einnahmen, Ausgaben und kumuliertem Saldo. */
export function projectCashflow(input: CashflowInput): ForecastMonth[] {
  const variableExpense = projectVariableTrend(input.variableExpenseHistory, input.horizonMonths);
  const variableIncome = projectFlatAverage(input.variableIncomeHistory, input.horizonMonths);

  const result: ForecastMonth[] = [];
  let cumulative = 0;
  for (let i = 0; i < input.horizonMonths; i++) {
    const incomeCents = input.fixedIncomeCents + variableIncome[i];
    const expenseCents = input.fixedExpenseCents + variableExpense[i];
    const netCents = incomeCents - expenseCents;
    cumulative += netCents;
    result.push({
      month: format(addMonths(input.startMonth, i), "yyyy-MM"),
      incomeFixedCents: input.fixedIncomeCents,
      incomeVariableCents: variableIncome[i],
      incomeCents,
      fixedCostsCents: input.fixedExpenseCents,
      variableCents: variableExpense[i],
      expenseCents,
      netCents,
      cumulativeNetCents: cumulative,
    });
  }
  return result;
}

async function getActiveContracts(db: DB) {
  const rows = await db
    .select({ contract: contracts })
    .from(contracts)
    .leftJoin(categories, eq(contracts.categoryId, categories.id))
    .where(and(eq(contracts.status, "ACTIVE"), excludeInternal));
  return rows.map((r) => r.contract);
}

function monthlyNormalized(cs: { averageAmountCents: number; intervalType: string }[]): number {
  return Math.round(
    cs.reduce((sum, c) => sum + Math.abs(c.averageAmountCents) / (INTERVAL_TO_MONTHS[c.intervalType] ?? 1), 0)
  );
}

/**
 * Prognose ab dem nächsten Monat. Basis: aktive Verträge (fix) plus die
 * letzten `lookbackMonths` vollen Monate der Buchungen ohne Vertrag (variabel).
 * Vertragszahlungen werden nicht doppelt gezählt.
 */
export async function getForecast(db: DB, horizonMonths = 6, lookbackMonths = 6): Promise<ForecastMonth[]> {
  const active = await getActiveContracts(db);
  const fixedExpenseCents = monthlyNormalized(active.filter((c) => c.averageAmountCents < 0));
  const fixedIncomeCents = monthlyNormalized(active.filter((c) => c.averageAmountCents > 0));

  const now = new Date();
  const from = startOfMonth(subMonths(now, lookbackMonths));
  const to = endOfMonth(subMonths(now, 1));
  const summaries = await getMonthlySummaries(
    db,
    { from: format(from, "yyyy-MM-dd"), to: format(to, "yyyy-MM-dd") },
    { withoutContract: true }
  );

  return projectCashflow({
    fixedIncomeCents,
    fixedExpenseCents,
    variableIncomeHistory: summaries.map((s) => Math.abs(s.incomeCents)),
    variableExpenseHistory: summaries.map((s) => Math.abs(s.expenseCents)),
    startMonth: addMonths(startOfMonth(now), 1),
    horizonMonths,
  });
}

export async function getUpcomingContractPayments(
  db: DB,
  horizonMonths = 3
): Promise<UpcomingContractPayment[]> {
  const activeContracts = await getActiveContracts(db);
  const today = format(new Date(), "yyyy-MM-dd");
  const cutoff = format(addMonths(new Date(), horizonMonths), "yyyy-MM-dd");

  return activeContracts
    .filter((c) => c.nextExpectedDate && c.nextExpectedDate >= today && c.nextExpectedDate <= cutoff)
    .map((c) => ({
      contractId: c.id,
      name: c.name,
      amountCents: c.averageAmountCents,
      dueDate: c.nextExpectedDate!,
    }))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}
