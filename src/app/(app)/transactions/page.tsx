import { and, count, desc, eq, gte, lte, like, or } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db } from "@/server/db/client";
import { transactions, categories, accounts } from "@/server/db/schema";
import { CategoryPicker } from "@/components/transactions/CategoryPicker";
import { AiSuggestPanel } from "@/components/transactions/AiSuggestPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCents, formatDate } from "@/lib/utils";


export const dynamic = "force-dynamic";
const parentCategories = alias(categories, "parent_categories");

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const { q, categoryId, from, to, onlyReview } = params;

  const conditions = [];
  if (q) {
    conditions.push(or(like(transactions.payee, `%${q}%`), like(transactions.purpose, `%${q}%`)));
  }
  if (categoryId) conditions.push(eq(transactions.categoryId, Number(categoryId)));
  if (from) conditions.push(gte(transactions.bookingDate, from));
  if (to) conditions.push(lte(transactions.bookingDate, to));
  if (onlyReview === "1") conditions.push(eq(transactions.categoryAssignedBy, "FALLBACK"));

  const rows = await db
    .select({
      id: transactions.id,
      bookingDate: transactions.bookingDate,
      payee: transactions.payee,
      purpose: transactions.purpose,
      amountCents: transactions.amountCents,
      categoryId: transactions.categoryId,
      categoryAssignedBy: transactions.categoryAssignedBy,
      accountName: accounts.name,
    })
    .from(transactions)
    .leftJoin(accounts, eq(transactions.accountId, accounts.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(transactions.bookingDate))
    .limit(200);

  const categoryRows = await db
    .select({ id: categories.id, name: categories.name, parentName: parentCategories.name })
    .from(categories)
    .leftJoin(parentCategories, eq(categories.parentId, parentCategories.id))
    .orderBy(categories.sortOrder);

  const totalCents = rows.reduce((sum, r) => sum + r.amountCents, 0);
  const pickerRows = categoryRows.filter((c) => c.parentName !== null);
  const [{ openCount }] = await db
    .select({ openCount: count() })
    .from(transactions)
    .where(eq(transactions.categoryAssignedBy, "FALLBACK"));

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Transaktionen</h1>
        <p className="text-sm text-muted-foreground">Detailanalyse mit Filter, Suche und Kategorisierung.</p>
      </div>

      <AiSuggestPanel openCount={openCount} aiEnabled={Boolean(process.env.ANTHROPIC_API_KEY)} />

      <Card>
        <CardContent className="pt-6">
          <form className="flex flex-wrap items-end gap-3" method="GET">
            <div className="flex w-full flex-col gap-1 sm:w-auto">
              <label className="text-xs text-muted-foreground">Suche</label>
              <Input name="q" defaultValue={q} placeholder="Empfänger/Verwendungszweck" className="w-full sm:w-56" />
            </div>
            <div className="flex w-full flex-col gap-1 sm:w-auto">
              <label className="text-xs text-muted-foreground">Kategorie</label>
              <select
                name="categoryId"
                defaultValue={categoryId ?? ""}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto"
              >
                <option value="">Alle</option>
                {categoryRows.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentName ? `${c.parentName} / ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex w-full flex-col gap-1 sm:w-auto">
              <label className="text-xs text-muted-foreground">Von</label>
              <Input type="date" name="from" defaultValue={from} className="w-full sm:w-40" />
            </div>
            <div className="flex w-full flex-col gap-1 sm:w-auto">
              <label className="text-xs text-muted-foreground">Bis</label>
              <Input type="date" name="to" defaultValue={to} className="w-full sm:w-40" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="onlyReview" value="1" defaultChecked={onlyReview === "1"} />
              Nur zur Prüfung
            </label>
            <Button type="submit" variant="secondary">
              Filtern
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {rows.length} Transaktionen · Summe {formatCents(totalCents)}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{r.payee || "(ohne Empfänger)"}</div>
                    <div className="text-xs text-muted-foreground">{formatDate(r.bookingDate)} · {r.accountName}</div>
                  </div>
                  <div className={`shrink-0 text-sm font-semibold ${r.amountCents < 0 ? "text-destructive" : "text-success"}`}>
                    {formatCents(r.amountCents)}
                  </div>
                </div>
                {r.purpose && <div className="line-clamp-2 text-xs text-muted-foreground">{r.purpose}</div>}
                <div className="flex items-center gap-2">
                  <CategoryPicker transactionId={r.id} categoryId={r.categoryId} categories={pickerRows} />
                  {r.categoryAssignedBy === "FALLBACK" && <Badge variant="secondary">Prüfen</Badge>}
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Datum</TableHead>
                <TableHead>Konto</TableHead>
                <TableHead>Empfänger</TableHead>
                <TableHead>Verwendungszweck</TableHead>
                <TableHead>Betrag</TableHead>
                <TableHead>Kategorie</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(r.bookingDate)}</TableCell>
                  <TableCell className="whitespace-nowrap">{r.accountName}</TableCell>
                  <TableCell className="max-w-56 truncate">{r.payee}</TableCell>
                  <TableCell className="max-w-72 truncate text-muted-foreground">{r.purpose}</TableCell>
                  <TableCell
                    className={`whitespace-nowrap font-medium ${r.amountCents < 0 ? "text-destructive" : "text-success"}`}
                  >
                    {formatCents(r.amountCents)}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <CategoryPicker
                        transactionId={r.id}
                        categoryId={r.categoryId}
                        categories={pickerRows}
                      />
                      {r.categoryAssignedBy === "FALLBACK" && <Badge variant="secondary">Prüfen</Badge>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
