import { db } from "../src/server/db/client";
import { categories, categoryRules } from "../src/server/db/schema";
import { seedCategories } from "./categories";
import { FALLBACK_CATEGORY } from "../src/server/services/categorization";
import { seedKeywordRules } from "./keywordRules";

async function main() {
  const existing = await db.select().from(categories).limit(1);
  if (existing.length > 0) {
    console.log("Kategorien bereits vorhanden – Seed übersprungen.");
    return;
  }

  const nameToId = new Map<string, number>();
  let sortOrder = 0;

  for (const cat of seedCategories) {
    const [parent] = await db
      .insert(categories)
      .values({ name: cat.name, color: cat.color, kind: cat.kind, isSystem: true, sortOrder: sortOrder++ })
      .returning();
    nameToId.set(cat.name, parent.id);

    for (const child of cat.children) {
      const [inserted] = await db
        .insert(categories)
        .values({
          name: child.name,
          color: child.color,
          kind: cat.kind,
          isFixed: child.fixed ?? false,
          isSystem: true,
          sortOrder: sortOrder++,
          parentId: parent.id,
        })
        .returning();
      nameToId.set(child.name, inserted.id);
    }
  }

  if (!nameToId.get(FALLBACK_CATEGORY)) throw new Error(`Fallback-Kategorie '${FALLBACK_CATEGORY}' fehlt im Seed.`);

  for (const rule of seedKeywordRules) {
    const categoryId = nameToId.get(rule.categoryName);
    if (!categoryId) {
      console.warn(`Kategorie "${rule.categoryName}" für Regel "${rule.pattern}" nicht gefunden.`);
      continue;
    }
    await db.insert(categoryRules).values({
      matchType: "KEYWORD",
      pattern: rule.pattern,
      categoryId,
      priority: rule.priority ?? 0,
      source: "SEED",
    });
  }

  console.log(`Seed abgeschlossen: ${nameToId.size} Kategorien, ${seedKeywordRules.length} Regeln.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
