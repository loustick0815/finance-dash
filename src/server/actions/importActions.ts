"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/server/db/client";
import { previewCsv, importCsv } from "@/server/services/csvImport";
import type { ColumnMapping } from "@/lib/csv/columnDetection";
import { requireSession } from "@/server/auth/session";

export async function previewCsvAction(formData: FormData) {
  await requireSession();
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("Keine Datei hochgeladen.");
  const buffer = Buffer.from(await file.arrayBuffer());
  return previewCsv(buffer);
}

export async function confirmImportAction(formData: FormData) {
  await requireSession();
  const file = formData.get("file");
  const mappingRaw = formData.get("mapping");
  if (!(file instanceof File)) throw new Error("Keine Datei hochgeladen.");
  if (typeof mappingRaw !== "string") throw new Error("Spalten-Mapping fehlt.");

  const buffer = Buffer.from(await file.arrayBuffer());
  const mapping: ColumnMapping = JSON.parse(mappingRaw);

  const result = await importCsv(db, file.name, buffer, mapping);

  revalidatePath("/import");
  revalidatePath("/transactions");
  revalidatePath("/contracts");
  revalidatePath("/");

  return result;
}
