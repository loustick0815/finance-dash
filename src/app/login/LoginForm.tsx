"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/server/actions/authActions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-border bg-card p-6">
      <h1 className="text-xl font-semibold">Finanzmodul</h1>
      <div className="flex flex-col gap-1">
        <label htmlFor="password" className="text-sm text-muted-foreground">
          Passwort
        </label>
        <Input id="password" name="password" type="password" autoComplete="current-password" autoFocus required />
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Prüfe…" : "Anmelden"}
      </Button>
    </form>
  );
}
