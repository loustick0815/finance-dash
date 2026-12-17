import { desc } from "drizzle-orm";
import { db } from "@/server/db/client";
import { importBatches } from "@/server/db/schema";
import { ImportWizard } from "@/components/import/ImportWizard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";


export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const batches = await db.select().from(importBatches).orderBy(desc(importBatches.importedAt)).limit(20);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Import</h1>
        <p className="text-sm text-muted-foreground">
          CSV-Export aus Finanzblick (oder anderen Banken) hochladen und einlesen.
        </p>
      </div>

      <ImportWizard />

      <Card>
        <CardHeader>
          <CardTitle>Import-Historie</CardTitle>
        </CardHeader>
        <CardContent>
          {batches.length === 0 ? (
            <p className="text-sm text-muted-foreground">Noch keine Importe durchgeführt.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Datei</TableHead>
                  <TableHead>Importiert am</TableHead>
                  <TableHead>Zeilen</TableHead>
                  <TableHead>Neu</TableHead>
                  <TableHead>Duplikate</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell>{b.filename}</TableCell>
                    <TableCell>{formatDate(b.importedAt)}</TableCell>
                    <TableCell>{b.rowCount}</TableCell>
                    <TableCell>{b.newCount}</TableCell>
                    <TableCell>{b.duplicateCount}</TableCell>
                    <TableCell>
                      <Badge variant={b.status === "COMPLETED" ? "success" : "destructive"}>{b.status}</Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
