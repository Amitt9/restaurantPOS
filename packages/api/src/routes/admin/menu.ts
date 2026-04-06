/**
 * packages/api/src/routes/admin/menu.ts
 * OWNER + MANAGER — full menu CRUD + modifier management
 *
 * POST   /api/admin/menu
 * PATCH  /api/admin/menu/:id
 * DELETE /api/admin/menu/:id
 * POST   /api/admin/menu/:id/modifiers
 * PATCH  /api/admin/menu/modifiers/:groupId
 * DELETE /api/admin/menu/modifiers/:groupId
 * POST   /api/admin/menu/modifiers/:groupId/options
 * PATCH  /api/admin/menu/options/:optionId
 * DELETE /api/admin/menu/options/:optionId
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, asc } from "drizzle-orm";
import { db, menuItem, modifierGroup, modifierOption } from "@rms/shared";
import { requireAuth } from "../../middleware/auth.js";
import { NotFoundError } from "../../middleware/errors.js";
import { logAudit } from "../../middleware/audit.js";

export const adminMenuRouter = new Hono();
adminMenuRouter.use("*", requireAuth(["OWNER","MANAGER"]));

const MenuItemSchema = z.object({
  name:              z.string().min(1).max(120),
  category:          z.string().min(1).max(60),
  description:       z.string().max(500).optional(),
  pricePaise:        z.number().int().min(1),
  imageUrl:          z.string().url().optional(),
  available:         z.boolean().default(true),
  isSpecial:         z.boolean().default(false),
  specialPricePaise: z.number().int().min(1).optional(),
  isVeg:             z.boolean().default(true),
  sortOrder:         z.number().int().default(0),
});

const ModifierGroupSchema = z.object({
  name:          z.string().min(1).max(60),
  required:      z.boolean().default(false),
  maxSelections: z.number().int().min(1).default(1),
  sortOrder:     z.number().int().default(0),
});

const ModifierOptionSchema = z.object({
  name:            z.string().min(1).max(60),
  priceDeltaPaise: z.number().int().default(0),
  sortOrder:       z.number().int().default(0),
});

// ── Menu item CRUD ─────────────────────────────────────────────────

adminMenuRouter.post("/", zValidator("json", MenuItemSchema), async (c) => {
  const body = c.req.valid("json");
  const [created] = await db.insert(menuItem).values(body).returning();
  logAudit({ user: c.var.user, action: "MENU_ITEM_CREATED", resourceType: "menu_item", resourceId: created.id, newValue: created });
  return c.json(created, 201);
});

adminMenuRouter.patch("/:id", zValidator("json", MenuItemSchema.partial()), async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  const body = c.req.valid("json");
  const [existing] = await db.select().from(menuItem).where(eq(menuItem.id, id)).limit(1);
  if (!existing) throw new NotFoundError("Menu item");
  const [updated] = await db.update(menuItem)
    .set({ ...body, updatedAt: new Date() }).where(eq(menuItem.id, id)).returning();
  logAudit({ user: c.var.user, action: "MENU_ITEM_UPDATED", resourceType: "menu_item", resourceId: id, oldValue: existing, newValue: body });
  return c.json(updated);
});

adminMenuRouter.delete("/:id", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  const [existing] = await db.select().from(menuItem).where(eq(menuItem.id, id)).limit(1);
  if (!existing) throw new NotFoundError("Menu item");
  // Soft-delete: mark unavailable and keep for order history
  await db.update(menuItem).set({ available: false, updatedAt: new Date() }).where(eq(menuItem.id, id));
  logAudit({ user: c.var.user, action: "MENU_ITEM_DELETED", resourceType: "menu_item", resourceId: id });
  return c.body(null, 204);
});

// ── Modifier groups ────────────────────────────────────────────────

adminMenuRouter.post("/:id/modifiers", zValidator("json", ModifierGroupSchema), async (c) => {
  const menuItemId = parseInt(c.req.param("id"), 10);
  const body = c.req.valid("json");
  const [existing] = await db.select({ id: menuItem.id }).from(menuItem).where(eq(menuItem.id, menuItemId)).limit(1);
  if (!existing) throw new NotFoundError("Menu item");
  const [created] = await db.insert(modifierGroup).values({ ...body, menuItemId }).returning();
  return c.json(created, 201);
});

adminMenuRouter.patch("/modifiers/:groupId", zValidator("json", ModifierGroupSchema.partial()), async (c) => {
  const groupId = parseInt(c.req.param("groupId"), 10);
  const body = c.req.valid("json");
  const [updated] = await db.update(modifierGroup).set(body).where(eq(modifierGroup.id, groupId)).returning();
  if (!updated) throw new NotFoundError("Modifier group");
  return c.json(updated);
});

adminMenuRouter.delete("/modifiers/:groupId", async (c) => {
  const groupId = parseInt(c.req.param("groupId"), 10);
  await db.delete(modifierGroup).where(eq(modifierGroup.id, groupId));
  return c.body(null, 204);
});

// ── Modifier options ───────────────────────────────────────────────

adminMenuRouter.post("/modifiers/:groupId/options", zValidator("json", ModifierOptionSchema), async (c) => {
  const groupId = parseInt(c.req.param("groupId"), 10);
  const body = c.req.valid("json");
  const [group] = await db.select({ id: modifierGroup.id }).from(modifierGroup).where(eq(modifierGroup.id, groupId)).limit(1);
  if (!group) throw new NotFoundError("Modifier group");
  const [created] = await db.insert(modifierOption).values({ ...body, groupId }).returning();
  return c.json(created, 201);
});

adminMenuRouter.patch("/options/:optionId", zValidator("json", ModifierOptionSchema.partial()), async (c) => {
  const optionId = parseInt(c.req.param("optionId"), 10);
  const body = c.req.valid("json");
  const [updated] = await db.update(modifierOption).set(body).where(eq(modifierOption.id, optionId)).returning();
  if (!updated) throw new NotFoundError("Modifier option");
  return c.json(updated);
});

adminMenuRouter.delete("/options/:optionId", async (c) => {
  const optionId = parseInt(c.req.param("optionId"), 10);
  await db.delete(modifierOption).where(eq(modifierOption.id, optionId));
  return c.body(null, 204);
});
