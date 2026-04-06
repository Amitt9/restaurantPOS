/**
 * packages/shared/src/auth.ts
 *
 * JWT auth utilities shared between API middleware and route handlers.
 * Uses the built-in Web Crypto API — no external dependencies.
 *
 * Access token:  15 minutes, carries { userId, role, email }
 * Refresh token: 30 days, stored server-side in user_session table
 */

import { SignJWT, jwtVerify } from "jose";

const ACCESS_SECRET  = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET  ?? "change-me-access-secret-32chars!!");
const REFRESH_SECRET = new TextEncoder().encode(process.env.JWT_REFRESH_SECRET ?? "change-me-refresh-secret-32chars!");

export type JwtPayload = {
  userId: string;
  email:  string;
  role:   "OWNER" | "MANAGER" | "OPERATOR";
};

export type JwtClaims = JwtPayload & {
  iat: number;
  exp: number;
};

/** Sign a 15-minute access token */
export async function signAccessToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(ACCESS_SECRET);
}

/** Sign a 30-day refresh token */
export async function signRefreshToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(REFRESH_SECRET);
}

/** Verify access token — throws if invalid or expired */
export async function verifyAccessToken(token: string): Promise<JwtClaims> {
  const { payload } = await jwtVerify(token, ACCESS_SECRET);
  return payload as unknown as JwtClaims;
}

/** Verify refresh token — throws if invalid or expired */
export async function verifyRefreshToken(token: string): Promise<JwtClaims> {
  const { payload } = await jwtVerify(token, REFRESH_SECRET);
  return payload as unknown as JwtClaims;
}

/** Hash password with Web Crypto PBKDF2 (Argon2 alternative, no native deps) */
export async function hashPassword(password: string): Promise<string> {
  const salt  = crypto.getRandomValues(new Uint8Array(16));
  const key   = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits  = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 310_000 },
    key, 256
  );
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2,"0")).join("");
  const hashHex = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2,"0")).join("");
  return `pbkdf2$${saltHex}$${hashHex}`;
}

/** Verify a password against a stored hash */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [, saltHex, expectedHex] = stored.split("$");
  const salt    = new Uint8Array(saltHex.match(/.{2}/g)!.map(h => parseInt(h, 16)));
  const key     = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits    = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 310_000 },
    key, 256
  );
  const actualHex = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2,"0")).join("");
  return actualHex === expectedHex;
}
