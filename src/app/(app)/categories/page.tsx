import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { categories, categoryRules } from "@/server/db/schema";
import {
  createCategoryAction,
  deleteCategoryAction,
  createRuleAction,
  deleteRuleAction,
} from "@/server/actions/categoryActions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categoryRows = await db.select().from(categories).orderBy(categories.sortOrder);
  const topLevel = categoryRows.filter((c) => !c.parentId);

  const ruleRows = await db
    .select({
      id: categoryRules.id,
      matchType: categoryRules.matchType,
      pattern: categoryRules.pattern,
      priority: categoryRules.priority,
      hitCount: categoryRules.hitCount,
      source: categoryRules.source,
      categoryName: categories.name,
    })
    .from(categoryRules)
    .leftJoin(categories, eq(categoryRules.categoryId, categories.id))
    .orderBy(categoryRules.priority);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Kategorien</h1>
        <p className="text-sm text-muted-foreground">
          Kategorien anpassen und Kategorisierungsregeln verwalten (inkl. selbstgelernter Regeln).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Kategorie hinzufügen</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createCategoryAction} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Name</label>
              <Input name="name" required className="w-48" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Farbe</label>
              <Input type="color" name="color" defaultValue="#6366f1" className="h-9 w-16 p-1" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Übergeordnete Kategorie</label>
              <select name="parentId" className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="">— Hauptkategorie —</option>
                {topLevel.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit">Anlegen</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Kategorienbaum</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3">
            {topLevel.map((parent) => (
              <div key={parent.id}>
                <div className="flex items-center gap-2">
                  <span className="inline-block size-3 rounded-full" style={{ background: parent.color }} />
                  <span className="font-medium">{parent.name}</span>
                  {parent.isSystem && <Badge variant="secondary">System</Badge>}
                  <form action={deleteCategoryAction.bind(null, parent.id)}>
                    <Button type="submit" variant="ghost" size="sm">
                      Löschen
                    </Button>
                  </form>
                </div>
                <div className="ml-6 flex flex-col gap-1 pt-1">
                  {categoryRows
                    .filter((c) => c.parentId === parent.id)
                    .map((child) => (
                      <div key={child.id} className="flex items-center gap-2 text-sm">
                        <span className="inline-block size-2 rounded-full" style={{ background: child.color }} />
                        <span>{child.name}</span>
                        {child.isSystem && <Badge variant="secondary">System</Badge>}
                        <form action={deleteCategoryAction.bind(null, child.id)}>
                          <Button type="submit" variant="ghost" size="sm">
                            Löschen
                          </Button>
                        </form>
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Regel hinzufügen</CardTitle>
        </CardHeader>
        <CardContent>
          <form action={createRuleAction} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Typ</label>
              <select name="matchType" className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                <option value="KEYWORD">Stichwort (enthält)</option>
                <option value="EXACT_PAYEE">Exakter Empfänger</option>
                <option value="REGEX">Regulärer Ausdruck</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Muster</label>
              <Input name="pattern" required className="w-56" placeholder="z.B. rewe" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Kategorie</label>
              <select name="categoryId" required className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                {categoryRows
                  .filter((c) => c.parentId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Priorität</label>
              <Input type="number" name="priority" defaultValue={0} className="w-20" />
            </div>
            <Button type="submit">Anlegen</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Regeln ({ruleRows.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Typ</TableHead>
                <TableHead>Muster</TableHead>
                <TableHead>Kategorie</TableHead>
                <TableHead>Priorität</TableHead>
                <TableHead>Treffer</TableHead>
                <TableHead>Quelle</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {ruleRows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.matchType}</TableCell>
                  <TableCell className="font-mono text-xs">{r.pattern}</TableCell>
                  <TableCell>{r.categoryName}</TableCell>
                  <TableCell>{r.priority}</TableCell>
                  <TableCell>{r.hitCount}</TableCell>
                  <TableCell>
                    <Badge variant={r.source === "LEARNED" || r.source === "MANUAL" ? "success" : "outline"}>
                      {r.source}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <form action={deleteRuleAction.bind(null, r.id)}>
                      <Button type="submit" variant="ghost" size="sm">
                        Löschen
                      </Button>
                    </form>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
