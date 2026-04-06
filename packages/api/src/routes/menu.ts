/**
 * packages/api/src/routes/menu.ts  — v2
 * GET /api/menu        — public (no auth needed for menu display)
 * PATCH /api/menu/:id/availability — requires MANAGER or OWNER
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { db, menuItem, modifierGroup, modifierOption } from "@rms/shared";
import { ToggleAvailabilitySchema } from "@rms/shared";
import { eq, asc } from "drizzle-orm";
import { NotFoundError } from "../middleware/errors.js";
import { requireAuth } from "../middleware/auth.js";

export const menuRouter = new Hono();

// Public endpoint — frontend needs menu even before session is chosen
menuRouter.get("/", async (c) => {
  const items = await db
    .select()
    .from(menuItem)
    .where(eq(menuItem.available, true))
    .orderBy(asc(menuItem.sortOrder));

  // Fetch modifier groups + options in one query
  const groups = await db.select().from(modifierGroup).orderBy(asc(modifierGroup.sortOrder));
  const options = await db.select().from(modifierOption).orderBy(asc(modifierOption.sortOrder));

  // Attach modifiers to items
  const groupsByItem = groups.reduce<Record<number, typeof groups>>((acc, g) => {
    if (!acc[g.menuItemId]) acc[g.menuItemId] = [];
    acc[g.menuItemId].push(g);
    return acc;
  }, {});
  const optionsByGroup = options.reduce<Record<number, typeof options>>((acc, o) => {
    if (!acc[o.groupId]) acc[o.groupId] = [];
    acc[o.groupId].push(o);
    return acc;
  }, {});

  // Group by category, include modifiers
  const grouped = items.reduce<Record<string, unknown[]>>((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    const itemGroups = (groupsByItem[item.id] ?? []).map(g => ({
      ...g, options: optionsByGroup[g.id] ?? [],
    }));
    acc[item.category].push({ ...item, modifierGroups: itemGroups });
    return acc;
  }, {});

  c.header("Cache-Control", "public, max-age=300, stale-while-revalidate=60");
  return c.json(grouped);
});

// Protected — quick toggle from POS (operator can 86 an item)
menuRouter.patch(
  "/:id/availability",
  requireAuth(["OWNER","MANAGER","OPERATOR"]),
  zValidator("json", ToggleAvailabilitySchema),
  async (c) => {
    const id = Number(c.req.param("id"));
    const { available } = c.req.valid("json");
    const [updated] = await db
      .update(menuItem)
      .set({ available, updatedAt: new Date() })
      .where(eq(menuItem.id, id))
      .returning();
    if (!updated) throw new NotFoundError("Menu item");
    c.header("Cache-Control", "no-store");
    return c.json(updated);
  }
);
