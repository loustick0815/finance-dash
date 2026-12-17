import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "fm_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 Tage

function getKey(): Uint8Array | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) return null;
  return new TextEncoder().encode(secret);
}

/** true, wenn Login-Konfiguration vollständig ist (AUTH_SECRET >= 32 Zeichen und Passwort-Hash gesetzt). */
export function isAuthConfigured(): boolean {
  return getKey() !== null && Boolean(process.env.APP_PASSWORD_HASH);
}

export async function createSessionToken(): Promise<string> {
  const key = getKey();
  if (!key) throw new Error("AUTH_SECRET fehlt oder ist kürzer als 32 Zeichen.");
  return new SignJWT({ sub: "owner" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(key);
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const key = getKey();
  if (!key || !token) return false;
  try {
    await jwtVerify(token, key, { algorithms: ["HS256"] });
    return true;
  } catch {
    return false;
  }
}
