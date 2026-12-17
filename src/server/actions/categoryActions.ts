"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { categories, categoryRules } from "@/server/db/schema";
import { requireSession } from "@/server/auth/session";

export async function createCategoryAction(formData: FormData) {
  await requireSession();
  const name = String(formData.get("name") ?? "").trim();
  const color = String(formData.get("color") ?? "#6366f1");
  const parentIdRaw = formData.get("parentId");
  if (!name) throw new Error("Name darf nicht leer sein.");

  await db.insert(categories).values({
    name,
    color,
    parentId: parentIdRaw ? Number(parentIdRaw) : null,
    isSystem: false,
  });
  revalidatePath("/categories");
}

export async function updateCategoryAction(
  id: number,
  input: { name?: string; color?: string; parentId?: number | null }
) {
  await requireSession();
  await db.update(categories).set(input).where(eq(categories.id, id));
  revalidatePath("/categories");
}

export async function deleteCategoryAction(id: number) {
  await requireSession();
  await db.delete(categories).where(eq(categories.id, id));
  revalidatePath("/categories");
  revalidatePath("/transactions");
}

export async function createRuleAction(formData: FormData) {
  await requireSession();
  const matchType = String(formData.get("matchType") ?? "KEYWORD") as "EXACT_PAYEE" | "KEYWORD" | "REGEX";
  const pattern = String(formData.get("pattern") ?? "").toLowerCase().trim();
  const categoryId = Number(formData.get("categoryId"));
  const priority = Number(formData.get("priority") ?? 0);
  if (!pattern) throw new Error("Muster darf nicht leer sein.");
  if (!categoryId) throw new Error("Kategorie muss ausgewählt werden.");

  await db.insert(categoryRules).values({
    matchType,
    pattern,
    categoryId,
    priority,
    source: "MANUAL",
  });
  revalidatePath("/categories");
}

export async function deleteRuleAction(id: number) {
  await requireSession();
  await db.delete(categoryRules).where(eq(categoryRules.id, id));
  revalidatePath("/categories");
}
