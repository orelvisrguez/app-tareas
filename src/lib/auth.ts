import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export type FamilyRole = "child" | "mother" | "father";

const COOKIE_NAME = "rutinas_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 14;

export function isFamilyConfigured() {
  return Boolean(
    process.env.TURSO_DATABASE_URL &&
      process.env.TURSO_AUTH_TOKEN &&
      process.env.SESSION_SECRET &&
      process.env.SESSION_SECRET.length >= 32 &&
      process.env.HIJA_PASSWORD &&
      process.env.MAMA_PASSWORD &&
      process.env.PAPA_PASSWORD,
  );
}

function sessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET debe tener al menos 32 caracteres.");
  }
  return secret;
}

function signature(value: string) {
  return createHmac("sha256", sessionSecret()).update(value).digest("base64url");
}

function configuredPassword(role: FamilyRole) {
  const names: Record<FamilyRole, string> = {
    child: "HIJA_PASSWORD",
    mother: "MAMA_PASSWORD",
    father: "PAPA_PASSWORD",
  };
  return process.env[names[role]];
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export async function authenticate(role: FamilyRole, password: string) {
  if (!isFamilyConfigured()) {
    throw new Error("La app aún no está configurada. Completa las variables de entorno indicadas en el README.");
  }
  const expected = configuredPassword(role);
  if (!expected || !safeEqual(password, expected)) {
    return false;
  }

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
  const value = `${role}.${expiresAt}`;
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, `${value}.${signature(value)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
  return true;
}

export async function getFamilyRole(): Promise<FamilyRole | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const [role, expiresAt, tokenSignature, ...extra] = token.split(".");
  if (
    extra.length ||
    (role !== "child" && role !== "mother" && role !== "father") ||
    !expiresAt ||
    !tokenSignature ||
    Number(expiresAt) <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  const value = `${role}.${expiresAt}`;
  if (!safeEqual(tokenSignature, signature(value))) return null;
  return role;
}

export async function requireFamilyRole() {
  const role = await getFamilyRole();
  if (!role) throw new Error("Inicia sesión para continuar.");
  return role;
}

export async function requireParentRole() {
  const role = await requireFamilyRole();
  if (role === "child") throw new Error("Esta acción requiere acceso de mamá o papá.");
  return role;
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
