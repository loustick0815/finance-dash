import Link from "next/link";
import { db } from "@/server/db/client";
import { getForecast, getUpcomingContractPayments } from "@/server/services/forecast";
import { ForecastChart } from "@/components/charts/ForecastChart";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCents, formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ForecastPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  const horizon = m === "12" ? 12 : m === "3" ? 3 : 6;

  const [forecast, upcoming] = await Promise.all([
    getForecast(db, horizon),
    getUpcomingContractPayments(db, horizon),
  ]);

  const hasData = forecast.some((f) => f.incomeCents > 0 || f.expenseCents > 0);
  const last = forecast[forecast.length - 1];
  const avgNet = forecast.length ? Math.round(forecast.reduce((s, f) => s + f.netCents, 0) / forecast.length) : 0;

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Prognose</h1>
          <p className="text-sm text-muted-foreground">
            Fixe Verträge plus Durchschnitt/Trend der übrigen Buchungen der letzten 6 Monate. Interne Buchungen sind ausgenommen.
          </p>
        </div>
        <div className="flex gap-1 text-sm">
          {[3, 6, 12].map((h) => (
            <Link
              key={h}
              href={`/forecast?m=${h}`}
              className={`rounded-md border px-3 py-1.5 ${h === horizon ? "bg-primary text-primary-foreground" : "bg-card"}`}
            >
              {h} Mon.
            </Link>
          ))}
        </div>
      </div>

      {!hasData ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Noch nicht genug Daten für eine Prognose. Importiere zunächst einige Monate an Kontoauszügen.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Ø Saldo pro Monat</CardTitle></CardHeader>
              <CardContent className={`text-lg font-semibold ${avgNet < 0 ? "text-red-600" : "text-green-600"}`}>{formatCents(avgNet)}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Saldo gesamt ({horizon} Mon.)</CardTitle></CardHeader>
              <CardContent className={`text-lg font-semibold ${(last?.cumulativeNetCents ?? 0) < 0 ? "text-red-600" : "text-green-600"}`}>
                {formatCents(last?.cumulativeNetCents ?? 0)}
              </CardContent>
            </Card>
            <Card className="col-span-2 md:col-span-1">
              <CardHeader className="pb-1"><CardTitle className="text-xs font-medium text-muted-foreground">Fixanteil der Ausgaben</CardTitle></CardHeader>
              <CardContent className="text-lg font-semibold">
                {last && last.expenseCents > 0 ? `${Math.round((last.fixedCostsCents / last.expenseCents) * 100)} %` : "–"}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Einnahmen, Ausgaben und kumulierter Saldo</CardTitle></CardHeader>
            <CardContent>
              <ForecastChart data={forecast} />
              <p className="mt-2 text-xs text-muted-foreground">
                Saldo = Summe aus Einnahmen minus Ausgaben ab nächstem Monat (ohne Kontostand zum Start).
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Monatswerte</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Monat</th>
                    <th className="pb-2 pr-3 text-right font-medium">Einnahmen</th>
                    <th className="pb-2 pr-3 text-right font-medium">Ausgaben</th>
                    <th className="pb-2 text-right font-medium">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {forecast.map((f) => (
                    <tr key={f.month} className="border-t border-border">
                      <td className="py-2 pr-3">{f.month}</td>
                      <td className="py-2 pr-3 text-right">{formatCents(f.incomeCents)}</td>
                      <td className="py-2 pr-3 text-right">{formatCents(f.expenseCents)}</td>
                      <td className={`py-2 text-right font-medium ${f.netCents < 0 ? "text-red-600" : "text-green-600"}`}>{formatCents(f.netCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader><CardTitle>Bekannte Vertragsfälligkeiten ({horizon} Monate)</CardTitle></CardHeader>
        <CardContent>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted-foreground">Keine anstehenden Vertragsfälligkeiten erkannt.</p>
          ) : (
            <ul className="flex flex-col gap-2 text-sm">
              {upcoming.map((u) => (
                <li key={`${u.contractId}-${u.dueDate}`} className="flex justify-between gap-3 border-b border-border pb-2 last:border-0">
                  <span className="truncate">{u.name}</span>
                  <span className="shrink-0 font-medium">
                    {formatCents(u.amountCents)} · {formatDate(u.dueDate)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
