"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/server/db/client";
import { applyManualCategorization } from "@/server/services/categorization";
import { requireSession } from "@/server/auth/session";

export async function recategorizeTransactionAction(transactionId: number, categoryId: number) {
  await requireSession();
  await applyManualCategorization(db, transactionId, categoryId);
  revalidatePath("/transactions");
  revalidatePath("/");
  revalidatePath("/contracts");
}
