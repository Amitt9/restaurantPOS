/**
 * packages/api/src/routes/auth.ts
 *
 * POST /api/auth/login          — email + password → tokens
 * POST /api/auth/refresh        — refresh token → new access token
 * POST /api/auth/logout         — revoke refresh token
 * GET  /api/auth/me             — current user info
 * POST /api/auth/change-password
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, and, gt } from "drizzle-orm";
import { db, pool, user, userSession, signAccessToken, signRefreshToken,
         verifyRefreshToken, verifyPassword, hashPassword } from "@rms/shared";
import { BadRequestError, NotFoundError, UnauthorizedError } from "../middleware/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { logAudit } from "../middleware/audit.js";

export const authRouter = new Hono();

const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(6),
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(10),
});

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(6),
  newPassword:     z.string().min(8).regex(/[A-Z]/, "Must contain uppercase")
                              .regex(/[0-9]/, "Must contain number"),
});

// ── POST /api/auth/login ──────────────────────────────────────────
authRouter.post("/login", zValidator("json", LoginSchema), async (c) => {
  const { email, password } = c.req.valid("json");
  const ip = c.req.header("x-forwarded-for") ?? "unknown";

  const [u] = await db.select().from(user).where(eq(user.email, email.toLowerCase())).limit(1);

  if (!u || !u.active) throw new UnauthorizedError("Invalid email or password");

  const valid = await verifyPassword(password, u.passwordHash);
  if (!valid) {
    logAudit({ action: "USER_LOGIN", resourceType: "user", resourceId: u.id,
               newValue: { success: false }, ipAddress: ip });
    throw new UnauthorizedError("Invalid email or password");
  }

  const payload = { userId: u.id, email: u.email, role: u.role as "OWNER"|"MANAGER"|"OPERATOR" };
  const [accessToken, refreshToken] = await Promise.all([
    signAccessToken(payload),
    signRefreshToken(payload),
  ]);

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await db.insert(userSession).values({
    userId: u.id, refreshToken,
    ipAddress: ip,
    userAgent: c.req.header("user-agent"),
    expiresAt,
  });

  await db.update(user).set({ lastLoginAt: new Date() }).where(eq(user.id, u.id));

  logAudit({ user: payload, action: "USER_LOGIN", resourceType: "user", resourceId: u.id,
             newValue: { success: true }, ipAddress: ip });

  return c.json({ accessToken, refreshToken, user: { id: u.id, email: u.email, name: u.name, role: u.role } });
});

// ── POST /api/auth/refresh ────────────────────────────────────────
authRouter.post("/refresh", zValidator("json", RefreshSchema), async (c) => {
  const { refreshToken } = c.req.valid("json");

  // Verify JWT signature first
  let claims;
  try { claims = await verifyRefreshToken(refreshToken); }
  catch { throw new UnauthorizedError("Invalid refresh token"); }

  // Verify it exists in DB and hasn't been revoked
  const [sess] = await db.select().from(userSession)
    .where(and(
      eq(userSession.refreshToken, refreshToken),
      eq(userSession.userId, claims.userId),
      gt(userSession.expiresAt, new Date()),
    )).limit(1);

  if (!sess || sess.revokedAt) throw new UnauthorizedError("Refresh token revoked or expired");

  // Fetch fresh user (role may have changed)
  const [u] = await db.select().from(user).where(eq(user.id, claims.userId)).limit(1);
  if (!u || !u.active) throw new UnauthorizedError("User not found or disabled");

  const payload = { userId: u.id, email: u.email, role: u.role as "OWNER"|"MANAGER"|"OPERATOR" };
  const newAccessToken = await signAccessToken(payload);

  return c.json({ accessToken: newAccessToken, user: { id: u.id, email: u.email, name: u.name, role: u.role } });
});

// ── POST /api/auth/logout ─────────────────────────────────────────
authRouter.post("/logout", zValidator("json", RefreshSchema), async (c) => {
  const { refreshToken } = c.req.valid("json");
  await db.update(userSession)
    .set({ revokedAt: new Date() })
    .where(eq(userSession.refreshToken, refreshToken));
  return c.json({ ok: true });
});

// ── GET /api/auth/me ──────────────────────────────────────────────
authRouter.get("/me", requireAuth(), async (c) => {
  const { userId } = c.var.user;
  const [u] = await db.select({
    id: user.id, email: user.email, name: user.name,
    role: user.role, lastLoginAt: user.lastLoginAt
  }).from(user).where(eq(user.id, userId)).limit(1);
  if (!u) throw new NotFoundError("User");
  return c.json(u);
});

// ── POST /api/auth/change-password ────────────────────────────────
authRouter.post("/change-password", requireAuth(), zValidator("json", ChangePasswordSchema), async (c) => {
  const { userId } = c.var.user;
  const { currentPassword, newPassword } = c.req.valid("json");

  const [u] = await db.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!u) throw new NotFoundError("User");

  const valid = await verifyPassword(currentPassword, u.passwordHash);
  if (!valid) throw new BadRequestError("Current password is incorrect");

  const newHash = await hashPassword(newPassword);
  await db.update(user).set({ passwordHash: newHash, updatedAt: new Date() }).where(eq(user.id, userId));

  // Revoke all existing sessions (force re-login on other devices)
  await db.update(userSession).set({ revokedAt: new Date() }).where(eq(userSession.userId, userId));

  logAudit({ user: c.var.user, action: "USER_UPDATED", resourceType: "user", resourceId: userId,
             newValue: { field: "password" }, ipAddress: c.req.header("x-forwarded-for") });

  return c.json({ ok: true });
});
