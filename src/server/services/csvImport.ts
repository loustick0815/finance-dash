import crypto from "node:crypto";
import Papa from "papaparse";
import { eq } from "drizzle-orm";
import type { DB } from "@/server/db/client";
import { accounts, transactions, importBatches } from "@/server/db/schema";
import { decodeCsvBuffer } from "@/lib/csv/encoding";
import { detectColumns, missingRequiredColumns, type ColumnMapping } from "@/lib/csv/columnDetection";
import { parseAmountToCents } from "@/lib/csv/parseAmount";
import { parseDateToIso } from "@/lib/csv/parseDate";
import { normalizePayee } from "@/lib/normalize";
import { categorizeTransaction } from "@/server/services/categorization";
import { detectAndPersistContracts } from "@/server/services/contracts";

const DEFAULT_ACCOUNT_NAME = "Hauptkonto";

export type CsvPreview = {
  headers: string[];
  sampleRows: Record<string, string>[];
  detectedMapping: ColumnMapping;
  missing: ReturnType<typeof missingRequiredColumns>;
  totalRows: number;
};

export function previewCsv(buffer: Buffer): CsvPreview {
  const text = decodeCsvBuffer(buffer);
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });

  const headers = parsed.meta.fields ?? [];
  const detectedMapping = detectColumns(headers);

  return {
    headers,
    sampleRows: parsed.data.slice(0, 10),
    detectedMapping,
    missing: missingRequiredColumns(detectedMapping),
    totalRows: parsed.data.length,
  };
}

function dedupHash(accountId: number, bookingDate: string, amountCents: number, payee: string, purpose: string) {
  const key = `${accountId}|${bookingDate}|${amountCents}|${normalizePayee(`${payee} ${purpose}`)}`;
  return crypto.createHash("sha256").update(key).digest("hex");
}

async function resolveAccountId(db: DB, cache: Map<string, number>, name: string): Promise<number> {
  const cached = cache.get(name);
  if (cached) return cached;

  const [existing] = await db.select().from(accounts).where(eq(accounts.name, name)).limit(1);
  if (existing) {
    cache.set(name, existing.id);
    return existing.id;
  }

  const [inserted] = await db.insert(accounts).values({ name }).returning();
  cache.set(name, inserted.id);
  return inserted.id;
}

export type ImportResult = {
  importBatchId: number;
  rowCount: number;
  newCount: number;
  duplicateCount: number;
  errorCount: number;
  contractsDetected: number;
};

export async function importCsv(
  db: DB,
  filename: string,
  buffer: Buffer,
  mapping: ColumnMapping
): Promise<ImportResult> {
  const text = decodeCsvBuffer(buffer);
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });

  const rows = parsed.data;
  const errors: { row: number; message: string }[] = [];
  const accountCache = new Map<string, number>();

  const [batch] = await db
    .insert(importBatches)
    .values({
      filename,
      detectedColumnMapping: mapping,
      rowCount: rows.length,
      status: "PENDING",
    })
    .returning();

  let newCount = 0;
  let duplicateCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    try {
      const bookingDateRaw = mapping.bookingDate ? row[mapping.bookingDate] : undefined;
      const payeeRaw = mapping.payee ? row[mapping.payee] : undefined;
      const amountRaw = mapping.amount ? row[mapping.amount] : undefined;
      if (!bookingDateRaw || !payeeRaw || !amountRaw) {
        throw new Error("Pflichtfeld (Datum/Empfänger/Betrag) fehlt in dieser Zeile.");
      }

      const bookingDate = parseDateToIso(bookingDateRaw);
      const valueDateRaw = mapping.valueDate ? row[mapping.valueDate] : undefined;
      const valueDate = valueDateRaw ? parseDateToIso(valueDateRaw) : null;
      const amountCents = parseAmountToCents(amountRaw);
      const purpose = mapping.purpose ? (row[mapping.purpose] ?? "") : "";
      const currency = mapping.currency ? (row[mapping.currency] ?? "EUR") : "EUR";
      const accountName = mapping.account && row[mapping.account] ? row[mapping.account] : DEFAULT_ACCOUNT_NAME;

      const accountId = await resolveAccountId(db, accountCache, accountName);
      const hash = dedupHash(accountId, bookingDate, amountCents, payeeRaw, purpose);

      const [existingTx] = await db
        .select({ id: transactions.id })
        .from(transactions)
        .where(eq(transactions.dedupHash, hash))
        .limit(1);

      if (existingTx) {
        duplicateCount++;
        continue;
      }

      const { categoryId, categoryAssignedBy } = await categorizeTransaction(db, {
        payee: payeeRaw,
        purpose,
      });

      await db.insert(transactions).values({
        accountId,
        bookingDate,
        valueDate,
        amountCents,
        currency,
        payee: payeeRaw.trim(),
        purpose: purpose.trim(),
        rawCategoryFinanzblick: null, // Fremdkategorien werden bewusst nicht übernommen
        categoryId,
        categoryAssignedBy,
        importBatchId: batch.id,
        dedupHash: hash,
      });

      newCount++;
    } catch (err) {
      errors.push({ row: i + 2, message: err instanceof Error ? err.message : String(err) });
    }
  }

  await db
    .update(importBatches)
    .set({
      newCount,
      duplicateCount,
      status: "COMPLETED",
      errorLog: errors.length > 0 ? errors : null,
    })
    .where(eq(importBatches.id, batch.id));

  const contractsDetected = await detectAndPersistContracts(db);

  return {
    importBatchId: batch.id,
    rowCount: rows.length,
    newCount,
    duplicateCount,
    errorCount: errors.length,
    contractsDetected,
  };
}
