"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { contracts } from "@/server/db/schema";
import { detectAndPersistContracts } from "@/server/services/contracts";
import { requireSession } from "@/server/auth/session";

export async function dismissContractAction(id: number) {
  await requireSession();
  await db.update(contracts).set({ status: "DISMISSED" }).where(eq(contracts.id, id));
  revalidatePath("/contracts");
  revalidatePath("/");
}

export async function reactivateContractAction(id: number) {
  await requireSession();
  await db.update(contracts).set({ status: "ACTIVE" }).where(eq(contracts.id, id));
  revalidatePath("/contracts");
  revalidatePath("/");
}

export async function renameContractAction(id: number, name: string) {
  await requireSession();
  await db.update(contracts).set({ name }).where(eq(contracts.id, id));
  revalidatePath("/contracts");
}

export async function rerunContractDetectionAction() {
  await requireSession();
  const count = await detectAndPersistContracts(db);
  revalidatePath("/contracts");
  revalidatePath("/");
  return count;
}
