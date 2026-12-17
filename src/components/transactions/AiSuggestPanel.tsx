"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { acceptSuggestionsAction, suggestCategoriesAction } from "@/server/actions/aiActions";
import type { AiSuggestion } from "@/server/services/aiSuggest";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export function AiSuggestPanel({ openCount, aiEnabled }: { openCount: number; aiEnabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [suggestions, setSuggestions] = useState<AiSuggestion[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [message, setMessage] = useState<string | null>(null);

  if (openCount === 0 && !suggestions) return null;

  const ask = () => {
    setMessage(null);
    startTransition(async () => {
      const res = await suggestCategoriesAction();
      if (res.error) {
        setMessage(res.error);
        return;
      }
      setSuggestions(res.suggestions);
      setSelected(new Set(res.suggestions.flatMap((s, i) => (s.confidence >= 0.7 ? [i] : []))));
      if (res.suggestions.length === 0) setMessage("Die KI hat keine verwertbaren Vorschläge geliefert.");
    });
  };

  const apply = () => {
    if (!suggestions) return;
    const items = suggestions.filter((_, i) => selected.has(i)).map((s) => ({ transactionIds: s.transactionIds, categoryId: s.categoryId }));
    startTransition(async () => {
      const res = await acceptSuggestionsAction(items);
      setMessage(`${res.applied} Buchungen zugeordnet. Für diese Empfänger gilt künftig eine Regel – ohne KI.`);
      setSuggestions(null);
      router.refresh();
    });
  };

  const toggle = (i: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <span className="font-medium">{openCount} Buchungen ohne Zuordnung.</span>{" "}
            <span className="text-muted-foreground">
              KI nur auf Knopfdruck. Gesendet werden nur Empfänger und Verwendungszweck, ohne Beträge, IBAN und Referenznummern.
            </span>
          </div>
          <Button onClick={ask} disabled={pending || !aiEnabled} className="w-full sm:w-auto">
            <Sparkles className="mr-2 size-4" />
            {pending && !suggestions ? "Frage KI…" : "KI-Vorschläge holen"}
          </Button>
        </div>

        {!aiEnabled && (
          <p className="text-sm text-muted-foreground">ANTHROPIC_API_KEY ist nicht gesetzt, daher sind KI-Vorschläge deaktiviert.</p>
        )}
        {message && <p className="text-sm">{message}</p>}

        {suggestions && suggestions.length > 0 && (
          <>
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
              {suggestions.map((s, i) => (
                <li key={`${s.payeeKey}-${i}`} className="flex items-start gap-3 p-3">
                  <input type="checkbox" className="mt-1 size-5" checked={selected.has(i)} onChange={() => toggle(i)} />
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="truncate font-medium">{s.payee || "(ohne Empfänger)"}</div>
                    {s.purposeSample && <div className="truncate text-xs text-muted-foreground">{s.purposeSample}</div>}
                    <div className="mt-1">
                      → {s.categoryName}{" "}
                      <span className="text-xs text-muted-foreground">
                        ({Math.round(s.confidence * 100)} %, {s.transactionIds.length} Buchung{s.transactionIds.length === 1 ? "" : "en"})
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <Button onClick={apply} disabled={pending || selected.size === 0}>
              {selected.size} Vorschläge übernehmen
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
