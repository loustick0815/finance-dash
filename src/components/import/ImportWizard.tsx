"use client";

import { useState } from "react";
import { previewCsvAction, confirmImportAction } from "@/server/actions/importActions";
import type { CsvPreview } from "@/server/services/csvImport";
import type { ImportResult } from "@/server/services/csvImport";
import { CsvColumnKey, COLUMN_LABELS, ColumnMapping, missingRequiredColumns } from "@/lib/csv/columnDetection";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const ALL_KEYS: CsvColumnKey[] = [
  "bookingDate",
  "valueDate",
  "payee",
  "purpose",
  "amount",
  "currency",
  "account",
];

const NONE = "__none__";

export function ImportWizard() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvPreview | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  async function handleFileSelected(selected: File) {
    setFile(selected);
    setResult(null);
    setError(null);
    setLoading(true);
    try {
      const formData = new FormData();
      formData.set("file", selected);
      const preview = await previewCsvAction(formData);
      setPreview(preview);
      setMapping(preview.detectedMapping);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.set("file", file);
      formData.set("mapping", JSON.stringify(mapping));
      const res = await confirmImportAction(formData);
      setResult(res);
      setPreview(null);
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) handleFileSelected(f);
  }

  const missing = preview ? missingRequiredColumns(mapping) : [];

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>CSV-Datei hochladen</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed p-6 text-center text-sm text-muted-foreground transition-colors",
              isDragging ? "border-primary bg-accent/50" : "border-border"
            )}
          >
            <span>CSV-Datei hierher ziehen oder klicken zum Auswählen</span>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelected(f);
              }}
              className="hidden"
            />
          </label>
          {file && <p className="text-sm text-muted-foreground">Ausgewählt: {file.name}</p>}
          {error && <p className="text-sm text-destructive">{error}</p>}
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardHeader>
            <CardTitle>Spalten zuordnen</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ALL_KEYS.map((key) => (
                <div key={key} className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    {COLUMN_LABELS[key]}
                    {(key === "bookingDate" || key === "payee" || key === "amount") && " *"}
                  </label>
                  <Select
                    value={mapping[key] ?? NONE}
                    onValueChange={(value) =>
                      setMapping((m) => ({ ...m, [key]: value === NONE ? undefined : value }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Keine Spalte" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Keine Spalte</SelectItem>
                      {preview.headers.map((h) => (
                        <SelectItem key={h} value={h}>
                          {h}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>

            {missing.length > 0 && (
              <p className="text-sm text-destructive">
                Pflichtfelder fehlen: {missing.map((m) => COLUMN_LABELS[m]).join(", ")}
              </p>
            )}

            <div>
              <p className="mb-2 text-sm font-medium">
                Vorschau (erste {preview.sampleRows.length} von {preview.totalRows} Zeilen)
              </p>
              <div className="max-h-80 overflow-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {preview.headers.map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.sampleRows.map((row, i) => (
                      <TableRow key={i}>
                        {preview.headers.map((h) => (
                          <TableCell key={h}>{row[h]}</TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            <Button onClick={handleConfirm} disabled={loading || missing.length > 0}>
              {loading ? "Importiere…" : "Import bestätigen"}
            </Button>
          </CardContent>
        </Card>
      )}

      {result && (
        <Card>
          <CardHeader>
            <CardTitle>Import abgeschlossen</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-sm">
            <p>Zeilen gesamt: {result.rowCount}</p>
            <p>Neu importiert: {result.newCount}</p>
            <p>Duplikate übersprungen: {result.duplicateCount}</p>
            <p>Fehlerhafte Zeilen: {result.errorCount}</p>
            <p>Erkannte/aktualisierte Verträge: {result.contractsDetected}</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
