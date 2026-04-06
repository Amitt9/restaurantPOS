/**
 * packages/api/src/routes/kot.ts  — v2
 * Now requires auth. Logic unchanged from concurrency-fixed version.
 */

import { Hono } from "hono";
import { db, session, restaurantTable, kot, orderItem, menuItem, kotItem } from "@rms/shared";
import { eq, sql, and } from "drizzle-orm";
import { NotFoundError, BadRequestError } from "../middleware/errors.js";
import { requireAuth } from "../middleware/auth.js";
import type { KotItem } from "@rms/shared";

export const kotRouter = new Hono();
kotRouter.use("*", requireAuth());

kotRouter.post("/", async (c) => {
  const sessionId = c.req.param("id");
  if (!sessionId) throw new BadRequestError("Session ID required");

  const [sess] = await db.select({ status: session.status, tableId: session.tableId })
    .from(session).where(eq(session.id, sessionId)).limit(1);
  if (!sess) throw new NotFoundError("Session");
  if (sess.status !== "open") throw new BadRequestError("Cannot print KOT for a closed session");

  const [table] = await db.select({ number: restaurantTable.number })
    .from(restaurantTable).where(eq(restaurantTable.id, sess.tableId)).limit(1);

  // Get order items for this session that haven't been KOT'd yet
  const orderItems = await db.select({
    id: orderItem.id,
    menuItemId: orderItem.menuItemId,
    name: menuItem.name,
    qty: orderItem.qty,
    unitPricePaise: orderItem.unitPricePaise
  })
  .from(orderItem)
  .innerJoin(menuItem, eq(orderItem.menuItemId, menuItem.id))
  .where(and(
    eq(orderItem.sessionId, sessionId),
    sql`NOT EXISTS (
      SELECT 1 FROM ${kotItem} ki
      JOIN ${kot} k ON k.id = ki.kot_id
      WHERE ki.order_item_id = ${orderItem.id} AND k.session_id = ${sessionId}
    )`
  ))
  .orderBy(orderItem.addedAt);

  if (!orderItems.length) throw new BadRequestError("No new items since last KOT");

  const snapshot: KotItem[] = orderItems.map((item: typeof orderItems[0]) => ({
    menuItemId: item.menuItemId, name: item.name, qty: item.qty, unitPricePaise: item.unitPricePaise,
  }));

  // Create new KOT
  const insertedKot = await db.insert(kot).values({
    sessionId,
    tableNumber: table.number,
    itemsSnapshot: snapshot,
    status: "pending"
  }).returning({ id: kot.id, status: kot.status, createdAt: kot.createdAt });

  const newKot = insertedKot[0];

  // Insert kot_item entries
  if (orderItems.length > 0) {
    const kotItemValues = orderItems.map((item: typeof orderItems[0]) => ({
      kotId: newKot.id,
      orderItemId: item.id
    }));
    await db.insert(kotItem).values(kotItemValues);
  }

  return c.json({
    id: newKot.id,
    sessionId,
    tableNumber: table.number,
    items: snapshot,
    status: newKot.status,
    createdAt: newKot.createdAt.toISOString()
  });
});
