"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, createSessionToken, isAuthConfigured } from "@/lib/auth/token";
import { verifyPassword } from "@/server/auth/password";
import { clearFailures, isLockedOut, registerFailure } from "@/server/auth/rateLimit";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!isAuthConfigured()) {
    return { error: "Login ist nicht konfiguriert (AUTH_SECRET und APP_PASSWORD_HASH setzen)." };
  }

  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";

  if (isLockedOut(ip)) {
    return { error: "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen." };
  }

  const password = formData.get("password");
  if (typeof password !== "string" || !verifyPassword(password, process.env.APP_PASSWORD_HASH)) {
    registerFailure(ip);
    return { error: "Passwort falsch." };
  }

  clearFailures(ip);
  const store = await cookies();
  store.set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  redirect("/");
}

export async function logoutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/login");
}
