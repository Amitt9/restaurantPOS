/**
 * packages/api/src/routes/items.ts  — v2
 * All routes require auth. Logic unchanged from concurrency-fixed version.
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { db, menuItem, session, orderItem } from "@rms/shared";
import { AddItemSchema, ChangeQtySchema, type OrderItem } from "@rms/shared";
import { eq, sql, and } from "drizzle-orm";
import { NotFoundError, BadRequestError, ConflictError } from "../middleware/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { logAudit } from "../middleware/audit.js";
import { broadcast } from "../ws.js";

export const itemsRouter = new Hono();
itemsRouter.use("*", requireAuth());

// ── POST /api/sessions/:id/items ──────────────────────────────────
itemsRouter.post("/", zValidator("json", AddItemSchema), async (c) => {
  const sessionId = c.req.param("id");
  if (!sessionId) throw new BadRequestError("Session ID required");

  const { menuItemId, qty } = c.req.valid("json");

  const [[sess], [item]] = await Promise.all([
    db.select({ status: session.status }).from(session).where(eq(session.id, sessionId)).limit(1),
    db.select({ pricePaise: menuItem.pricePaise, name: menuItem.name, available: menuItem.available })
      .from(menuItem).where(eq(menuItem.id, menuItemId)).limit(1),
  ]);

  if (!sess)    throw new NotFoundError("Session");
  if (sess.status !== "open") throw new BadRequestError("Session is not open");
  if (!item)    throw new NotFoundError("Menu item");
  if (!item.available) throw new BadRequestError(`${item.name} is currently unavailable`);

  // Check if item already exists
  const existingItem = await db.select().from(orderItem)
    .where(and(eq(orderItem.sessionId, sessionId), eq(orderItem.menuItemId, menuItemId)))
    .limit(1);

  let upserted;
  if (existingItem.length > 0) {
    // Update existing
    const updated = await db.update(orderItem)
      .set({
        qty: existingItem[0].qty + qty,
        version: existingItem[0].version + 1,
        updatedAt: new Date()
      })
      .where(eq(orderItem.id, existingItem[0].id))
      .returning({ id: orderItem.id, qty: orderItem.qty, version: orderItem.version, addedAt: orderItem.addedAt });
    upserted = updated[0];
  } else {
    // Insert new
    const inserted = await db.insert(orderItem).values({
      sessionId,
      menuItemId,
      qty,
      unitPricePaise: item.pricePaise,
      version: 0,
      addedAt: new Date(),
      updatedAt: new Date()
    }).returning({ id: orderItem.id, qty: orderItem.qty, version: orderItem.version, addedAt: orderItem.addedAt });
    upserted = inserted[0];
  }

  const response: OrderItem = {
    id: upserted.id, sessionId, menuItemId, menuItemName: item.name,
    qty: upserted.qty, unitPricePaise: item.pricePaise,
    lineTotalPaise: upserted.qty * item.pricePaise,
    version: upserted.version, addedAt: upserted.addedAt.toISOString(),
  };

  logAudit({ user: c.var.user, action: "ORDER_ITEM_ADDED", resourceType: "order_item",
             resourceId: upserted.id, newValue: { name: item.name, qty, sessionId } });
  broadcast({ type: "item_changed", payload: { sessionId, item: response } });
  return c.json(response);
});

// ── PATCH /api/sessions/:id/items/:itemId ─────────────────────────
itemsRouter.patch("/:itemId", zValidator("json", ChangeQtySchema), async (c) => {
  const sessionId = c.req.param("id");
  const itemId    = c.req.param("itemId");
  if (!sessionId || !itemId) throw new BadRequestError("Session ID and Item ID required");

  const { delta, version } = c.req.valid("json");

  // Get current item
  const currentItems = await db.select().from(orderItem)
    .where(and(eq(orderItem.id, itemId), eq(orderItem.sessionId, sessionId)))
    .limit(1);

  if (!currentItems.length) throw new NotFoundError("Order item");
  const currentItem = currentItems[0];

  if (currentItem.version !== version) throw new ConflictError("Version mismatch — refetch and retry");

  const newQty = currentItem.qty + delta;
  if (newQty <= 0) {
    // Delete the item
    await db.delete(orderItem).where(eq(orderItem.id, itemId));
    // Get menu item name for response
    const menuItems = await db.select({ name: menuItem.name }).from(menuItem)
      .where(eq(menuItem.id, currentItem.menuItemId)).limit(1);
    const response: OrderItem = {
      id: currentItem.id, sessionId, menuItemId: currentItem.menuItemId,
      menuItemName: menuItems[0]?.name ?? "Unknown",
      qty: 0, unitPricePaise: currentItem.unitPricePaise,
      lineTotalPaise: 0, version: currentItem.version + 1,
      addedAt: currentItem.addedAt.toISOString(),
    };
    broadcast({ type: "item_changed", payload: { sessionId, item: response } });
    return c.json(response);
  } else {
    // Update the item
    const updated = await db.update(orderItem)
      .set({ qty: newQty, version: currentItem.version + 1, updatedAt: new Date() })
      .where(eq(orderItem.id, itemId))
      .returning();

    const updatedItem = updated[0];
    const menuItems = await db.select({ name: menuItem.name }).from(menuItem)
      .where(eq(menuItem.id, updatedItem.menuItemId)).limit(1);

    const response: OrderItem = {
      id: updatedItem.id, sessionId, menuItemId: updatedItem.menuItemId,
      menuItemName: menuItems[0]?.name ?? "Unknown",
      qty: updatedItem.qty, unitPricePaise: updatedItem.unitPricePaise,
      lineTotalPaise: updatedItem.qty * updatedItem.unitPricePaise,
      version: updatedItem.version, addedAt: updatedItem.addedAt.toISOString(),
    };

    logAudit({ user: c.var.user, action: "ORDER_ITEM_UPDATED", resourceType: "order_item",
               resourceId: itemId, newValue: { qty: newQty, sessionId } });
    broadcast({ type: "item_changed", payload: { sessionId, item: response } });
    return c.json(response);
  }
});

// ── DELETE /api/sessions/:id/items/:itemId ────────────────────────
itemsRouter.delete("/:itemId", async (c) => {
  const sessionId = c.req.param("id");
  const itemId    = c.req.param("itemId");
  if (!sessionId || !itemId) throw new BadRequestError("Session ID and Item ID required");

  const deleted = await db.delete(orderItem)
    .where(and(eq(orderItem.id, itemId), eq(orderItem.sessionId, sessionId)))
    .returning({ id: orderItem.id });

  if (!deleted.length) throw new NotFoundError("Order item");

  logAudit({ user: c.var.user, action: "ORDER_ITEM_DELETED", resourceType: "order_item", resourceId: itemId });
  return c.body(null, 204);
});
