"use client";

import { useTransition } from "react";
import { recategorizeTransactionAction } from "@/server/actions/transactionActions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type CategoryOption = { id: number; name: string; parentName: string | null };

export function CategoryPicker({
  transactionId,
  categoryId,
  categories,
}: {
  transactionId: number;
  categoryId: number | null;
  categories: CategoryOption[];
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <Select
      value={categoryId ? String(categoryId) : undefined}
      onValueChange={(value) => {
        startTransition(() => {
          recategorizeTransactionAction(transactionId, Number(value));
        });
      }}
      disabled={isPending}
    >
      <SelectTrigger className="h-9 w-full text-xs md:h-8 md:w-48">
        <SelectValue placeholder="Kategorie wählen" />
      </SelectTrigger>
      <SelectContent>
        {categories.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            {c.parentName ? `${c.parentName} / ${c.name}` : c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
