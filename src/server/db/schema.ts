import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, uniqueIndex, index, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  bankName: text("bank_name"),
  kontonummerMasked: text("kontonummer_masked"),
  type: text("type").notNull().default("girokonto"),
  finanzblickAccountRef: text("finanzblick_account_ref"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});

export const categories = sqliteTable("categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  parentId: integer("parent_id").references((): AnySQLiteColumn => categories.id, {
    onDelete: "set null",
  }),
  color: text("color").notNull().default("#6366f1"),
  isSystem: integer("is_system", { mode: "boolean" }).notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  // INCOME = Einnahme, EXPENSE = Ausgabe, INTERNAL = interne Buchung (Sparen, Umbuchung) – zählt nicht in Einnahmen/Ausgaben
  kind: text("kind", { enum: ["INCOME", "EXPENSE", "INTERNAL"] })
    .notNull()
    .default("EXPENSE"),
  // Fixkosten-Kategorie (Abos, Versicherungen, Finanzierung) – für die Fix/Variabel-Auswertung
  isFixed: integer("is_fixed", { mode: "boolean" }).notNull().default(false),
});

export const categoryRules = sqliteTable(
  "category_rules",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    matchType: text("match_type", {
      enum: ["EXACT_PAYEE", "KEYWORD", "REGEX"],
    }).notNull(),
    pattern: text("pattern").notNull(),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    priority: integer("priority").notNull().default(0),
    hitCount: integer("hit_count").notNull().default(0),
    source: text("source", { enum: ["SEED", "LEARNED", "MANUAL"] })
      .notNull()
      .default("SEED"),
    lastMatchedAt: text("last_matched_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(current_timestamp)`),
  },
  (table) => [
    uniqueIndex("category_rules_pattern_type_unique").on(table.matchType, table.pattern),
  ]
);

export const importBatches = sqliteTable("import_batches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  filename: text("filename").notNull(),
  importedAt: text("imported_at")
    .notNull()
    .default(sql`(current_timestamp)`),
  detectedColumnMapping: text("detected_column_mapping", { mode: "json" }),
  rowCount: integer("row_count").notNull().default(0),
  newCount: integer("new_count").notNull().default(0),
  duplicateCount: integer("duplicate_count").notNull().default(0),
  status: text("status", { enum: ["PENDING", "COMPLETED", "FAILED"] })
    .notNull()
    .default("PENDING"),
  errorLog: text("error_log", { mode: "json" }),
});

export const contracts = sqliteTable("contracts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  categoryId: integer("category_id").references(() => categories.id, {
    onDelete: "set null",
  }),
  normalizedPayeeKey: text("normalized_payee_key").notNull(),
  averageAmountCents: integer("average_amount_cents").notNull(),
  amountToleranceCents: integer("amount_tolerance_cents").notNull().default(0),
  intervalType: text("interval_type", {
    enum: ["MONTHLY", "QUARTERLY", "YEARLY", "IRREGULAR"],
  }).notNull(),
  lastTransactionDate: text("last_transaction_date").notNull(),
  nextExpectedDate: text("next_expected_date"),
  status: text("status", { enum: ["ACTIVE", "ENDED", "DISMISSED"] })
    .notNull()
    .default("ACTIVE"),
  confidenceScore: integer("confidence_score").notNull().default(0),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(current_timestamp)`),
});

export const transactions = sqliteTable(
  "transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    bookingDate: text("booking_date").notNull(),
    valueDate: text("value_date"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("EUR"),
    payee: text("payee").notNull().default(""),
    purpose: text("purpose").notNull().default(""),
    rawCategoryFinanzblick: text("raw_category_finanzblick"),
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    categoryAssignedBy: text("category_assigned_by", {
      enum: ["RULE", "MANUAL", "FALLBACK"],
    })
      .notNull()
      .default("FALLBACK"),
    importBatchId: integer("import_batch_id").references(() => importBatches.id, {
      onDelete: "set null",
    }),
    dedupHash: text("dedup_hash").notNull(),
    contractId: integer("contract_id").references(() => contracts.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("transactions_dedup_hash_unique").on(table.dedupHash),
    index("transactions_booking_date_idx").on(table.bookingDate),
    index("transactions_category_id_idx").on(table.categoryId),
    index("transactions_contract_id_idx").on(table.contractId),
  ]
);
