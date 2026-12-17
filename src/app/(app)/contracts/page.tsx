import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { contracts, categories } from "@/server/db/schema";
import {
  dismissContractAction,
  reactivateContractAction,
  rerunContractDetectionAction,
} from "@/server/actions/contractActions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCents, formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const INTERVAL_LABELS: Record<string, string> = {
  MONTHLY: "Monatlich",
  QUARTERLY: "Quartalsweise",
  YEARLY: "Jährlich",
  IRREGULAR: "Unregelmäßig",
};

export default async function ContractsPage() {
  const rows = await db
    .select({
      id: contracts.id,
      name: contracts.name,
      categoryName: categories.name,
      averageAmountCents: contracts.averageAmountCents,
      intervalType: contracts.intervalType,
      nextExpectedDate: contracts.nextExpectedDate,
      status: contracts.status,
      confidenceScore: contracts.confidenceScore,
    })
    .from(contracts)
    .leftJoin(categories, eq(contracts.categoryId, categories.id))
    .orderBy(contracts.nextExpectedDate);

  const active = rows.filter((r) => r.status === "ACTIVE");
  const dismissed = rows.filter((r) => r.status === "DISMISSED");

  const monthlyEquivalentCents = active
    .filter((c) => c.averageAmountCents < 0)
    .reduce((sum, c) => {
      const months = c.intervalType === "YEARLY" ? 12 : c.intervalType === "QUARTERLY" ? 3 : 1;
      return sum + Math.abs(c.averageAmountCents) / months;
    }, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Verträge</h1>
          <p className="text-sm text-muted-foreground">
            Automatisch erkannte wiederkehrende Zahlungen (Abos, Versicherungen, Miete, …).
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            await rerunContractDetectionAction();
          }}
        >
          <Button type="submit" variant="secondary">
            Erkennung erneut ausführen
          </Button>
        </form>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{active.length} aktive Verträge · {formatCents(Math.round(monthlyEquivalentCents))} / Monat (normiert)</CardTitle>
        </CardHeader>
        <CardContent>
          {active.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Noch keine Verträge erkannt. Nach dem Import wiederkehrender Zahlungen (mind. 2-3 Vorkommen) erscheinen sie hier.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Kategorie</TableHead>
                  <TableHead>Betrag</TableHead>
                  <TableHead>Intervall</TableHead>
                  <TableHead>Nächste Fälligkeit</TableHead>
                  <TableHead>Konfidenz</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.name}</TableCell>
                    <TableCell>{c.categoryName ?? "—"}</TableCell>
                    <TableCell>{formatCents(c.averageAmountCents)}</TableCell>
                    <TableCell>{INTERVAL_LABELS[c.intervalType] ?? c.intervalType}</TableCell>
                    <TableCell>{c.nextExpectedDate ? formatDate(c.nextExpectedDate) : "—"}</TableCell>
                    <TableCell>
                      <Badge variant={c.confidenceScore >= 70 ? "success" : "secondary"}>
                        {c.confidenceScore}%
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <form action={dismissContractAction.bind(null, c.id)}>
                        <Button type="submit" variant="ghost" size="sm">
                          Verwerfen
                        </Button>
                      </form>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {dismissed.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Verworfene Verträge ({dismissed.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Betrag</TableHead>
                  <TableHead>Intervall</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {dismissed.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>{c.name}</TableCell>
                    <TableCell>{formatCents(c.averageAmountCents)}</TableCell>
                    <TableCell>{INTERVAL_LABELS[c.intervalType] ?? c.intervalType}</TableCell>
                    <TableCell>
                      <form action={reactivateContractAction.bind(null, c.id)}>
                        <Button type="submit" variant="ghost" size="sm">
                          Reaktivieren
                        </Button>
                      </form>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
