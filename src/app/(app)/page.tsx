import { format, startOfMonth, endOfMonth } from "date-fns";
import { db } from "@/server/db/client";
import { getMonthlyFinancialNeed, getMonthlySummaries } from "@/server/services/analytics";
import { getUpcomingContractPayments } from "@/server/services/forecast";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatCents, formatDate } from "@/lib/utils";
import Link from "next/link";


export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const now = new Date();
  const from = format(startOfMonth(now), "yyyy-MM-dd");
  const to = format(endOfMonth(now), "yyyy-MM-dd");

  const [need, monthSummaries, upcoming] = await Promise.all([
    getMonthlyFinancialNeed(db),
    getMonthlySummaries(db, { from, to }),
    getUpcomingContractPayments(db, 1),
  ]);

  const current = monthSummaries.at(-1);
  const incomeCents = current?.incomeCents ?? 0;
  const expenseCents = current?.expenseCents ?? 0;
  const balanceCents = incomeCents + expenseCents;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Übersicht</h1>
        <p className="text-sm text-muted-foreground">
          Stand: {formatDate(now)} · aktueller Monat {format(now, "MMMM yyyy")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle>Einnahmen (Monat)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold text-success">
            {formatCents(incomeCents)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Ausgaben (Monat)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold text-destructive">
            {formatCents(Math.abs(expenseCents))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Saldo (Monat)</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{formatCents(balanceCents)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Monatlicher Finanzbedarf</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{formatCents(need.totalCents)}</CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Finanzbedarf im Detail</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <span>Fixkosten aus Verträgen (monatsnormiert)</span>
              <span className="font-medium">{formatCents(need.fixedCostsCents)}</span>
            </div>
            <div className="flex justify-between">
              <span>Ø variable Ausgaben ({need.monthsAnalyzed} Monate)</span>
              <span className="font-medium">{formatCents(need.variableAverageCents)}</span>
            </div>
            <div className="mt-2 flex justify-between border-t border-border pt-2 font-semibold">
              <span>Gesamt</span>
              <span>{formatCents(need.totalCents)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Anstehende Vertragsfälligkeiten (30 Tage)</CardTitle>
          </CardHeader>
          <CardContent>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">Keine anstehenden Fälligkeiten erkannt.</p>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {upcoming.map((u) => (
                  <li key={u.contractId} className="flex justify-between">
                    <span>{u.name}</span>
                    <span className="font-medium">
                      {formatCents(u.amountCents)} · {formatDate(u.dueDate)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/contracts" className="mt-3 inline-block text-sm text-primary underline">
              Alle Verträge ansehen →
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
