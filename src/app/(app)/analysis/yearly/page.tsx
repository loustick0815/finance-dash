import Link from "next/link";
import { db } from "@/server/db/client";
import { getCategoryBreakdown, getMonthlySummaries } from "@/server/services/analytics";
import { CategoryBreakdownChart } from "@/components/charts/CategoryBreakdownChart";
import { MonthlyTrendChart } from "@/components/charts/MonthlyTrendChart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatCents } from "@/lib/utils";


export const dynamic = "force-dynamic";

export default async function YearlyAnalysisPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const { year: yearParam } = await searchParams;
  const year = yearParam ? Number(yearParam) : new Date().getFullYear();

  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  const [breakdown, monthly] = await Promise.all([
    getCategoryBreakdown(db, { from, to }),
    getMonthlySummaries(db, { from, to }),
  ]);

  const incomeTotal = monthly.reduce((s, m) => s + m.incomeCents, 0);
  const expenseTotal = monthly.reduce((s, m) => s + m.expenseCents, 0);

  const expenseBreakdown = breakdown.filter((b) => b.totalCents < 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Jahresanalyse {year}</h1>
          <p className="text-sm text-muted-foreground">Kategorien-Aufschlüsselung und Monatsverlauf.</p>
        </div>
        <div className="flex gap-2">
          <Link href={`/analysis/yearly?year=${year - 1}`}>
            <Button variant="outline" size="sm">
              ← {year - 1}
            </Button>
          </Link>
          <Link href={`/analysis/yearly?year=${year + 1}`}>
            <Button variant="outline" size="sm">
              {year + 1} →
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Einnahmen {year}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold text-success">{formatCents(incomeTotal)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Ausgaben {year}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold text-destructive">
            {formatCents(Math.abs(expenseTotal))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Saldo {year}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{formatCents(incomeTotal + expenseTotal)}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Einnahmen vs. Ausgaben je Monat</CardTitle>
        </CardHeader>
        <CardContent>
          {monthly.length === 0 ? (
            <p className="text-sm text-muted-foreground">Keine Transaktionen für {year} vorhanden.</p>
          ) : (
            <MonthlyTrendChart data={monthly} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Ausgaben nach Kategorie</CardTitle>
        </CardHeader>
        <CardContent>
          {expenseBreakdown.length === 0 ? (
            <p className="text-sm text-muted-foreground">Keine Ausgaben für {year} vorhanden.</p>
          ) : (
            <CategoryBreakdownChart data={expenseBreakdown} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
