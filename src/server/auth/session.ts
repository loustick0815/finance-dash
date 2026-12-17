import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/token";

export async function hasSession(): Promise<boolean> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

/** In jeder Server Action und jedem Datenzugriff aufrufen – das Proxy ist nur eine erste Hürde. */
export async function requireSession(): Promise<void> {
  if (!(await hasSession())) redirect("/login");
}
