/**
 * packages/api/src/routes/admin/users.ts
 * OWNER only — user management
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, user, hashPassword } from "@rms/shared";
import { requireAuth } from "../../middleware/auth.js";
import { BadRequestError, NotFoundError } from "../../middleware/errors.js";
import { logAudit } from "../../middleware/audit.js";

export const adminUsersRouter = new Hono();
adminUsersRouter.use("*", requireAuth(["OWNER"]));

const CreateUserSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(8),
  name:     z.string().min(2).max(80),
  role:     z.enum(["OWNER","MANAGER","OPERATOR"]).default("OPERATOR"),
});
const UpdateUserSchema = z.object({
  name:   z.string().min(2).max(80).optional(),
  role:   z.enum(["OWNER","MANAGER","OPERATOR"]).optional(),
  active: z.boolean().optional(),
});

adminUsersRouter.get("/", async (c) => {
  const users = await db.select({
    id: user.id, email: user.email, name: user.name,
    role: user.role, active: user.active, lastLoginAt: user.lastLoginAt, createdAt: user.createdAt,
  }).from(user).orderBy(user.createdAt);
  return c.json(users);
});

adminUsersRouter.post("/", zValidator("json", CreateUserSchema), async (c) => {
  const body = c.req.valid("json");
  const [existing] = await db.select({ id: user.id }).from(user).where(eq(user.email, body.email.toLowerCase())).limit(1);
  if (existing) throw new BadRequestError("Email already in use");
  const passwordHash = await hashPassword(body.password);
  const [newUser] = await db.insert(user).values({
    email: body.email.toLowerCase(), passwordHash, name: body.name, role: body.role,
  }).returning({ id: user.id, email: user.email, name: user.name, role: user.role });
  logAudit({ user: c.var.user, action: "USER_CREATED", resourceType: "user", resourceId: newUser.id, newValue: { email: newUser.email, role: newUser.role } });
  return c.json(newUser, 201);
});

adminUsersRouter.patch("/:id", zValidator("json", UpdateUserSchema), async (c) => {
  const id = c.req.param("id");
  const body = c.req.valid("json");
  const [existing] = await db.select().from(user).where(eq(user.id, id)).limit(1);
  if (!existing) throw new NotFoundError("User");
  const [updated] = await db.update(user).set({ ...body, updatedAt: new Date() }).where(eq(user.id, id))
    .returning({ id: user.id, email: user.email, name: user.name, role: user.role, active: user.active });
  logAudit({ user: c.var.user, action: "USER_UPDATED", resourceType: "user", resourceId: id, oldValue: existing, newValue: body });
  return c.json(updated);
});

adminUsersRouter.delete("/:id", async (c) => {
  const id = c.req.param("id");
  if (id === c.var.user.userId) throw new BadRequestError("Cannot disable your own account");
  const [existing] = await db.select().from(user).where(eq(user.id, id)).limit(1);
  if (!existing) throw new NotFoundError("User");
  await db.update(user).set({ active: false, updatedAt: new Date() }).where(eq(user.id, id));
  logAudit({ user: c.var.user, action: "USER_UPDATED", resourceType: "user", resourceId: id, newValue: { active: false } });
  return c.body(null, 204);
});
