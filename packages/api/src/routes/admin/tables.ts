/**
 * packages/api/src/routes/admin/tables.ts
 * OWNER + MANAGER — dynamic table management
 *
 * GET    /api/admin/tables
 * POST   /api/admin/tables
 * PATCH  /api/admin/tables/:id
 * DELETE /api/admin/tables/:id  (soft-deactivate)
 * PATCH  /api/admin/tables/:id/position  (floor plan drag)
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, asc } from "drizzle-orm";
import { db, restaurantTable } from "@rms/shared";
import { requireAuth } from "../../middleware/auth.js";
import { BadRequestError, NotFoundError } from "../../middleware/errors.js";
import { logAudit } from "../../middleware/audit.js";
import { broadcast } from "../../ws.js";

export const adminTablesRouter = new Hono();
adminTablesRouter.use("*", requireAuth(["OWNER","MANAGER"]));

const CreateTableSchema = z.object({
  number:   z.number().int().min(1).max(999),
  label:    z.string().max(30).optional(),
  section:  z.string().max(60).optional(),
  capacity: z.number().int().min(1).max(50).default(4),
  posX:     z.number().int().default(0),
  posY:     z.number().int().default(0),
});

const UpdateTableSchema = z.object({
  label:    z.string().max(30).optional(),
  section:  z.string().max(60).optional(),
  capacity: z.number().int().min(1).max(50).optional(),
  active:   z.boolean().optional(),
});

const PositionSchema = z.object({
  posX: z.number().int(),
  posY: z.number().int(),
});

adminTablesRouter.get("/", async (c) => {
  const tables = await db.select().from(restaurantTable).orderBy(asc(restaurantTable.number));
  return c.json(tables);
});

adminTablesRouter.post("/", zValidator("json", CreateTableSchema), async (c) => {
  const body = c.req.valid("json");
  const [existing] = await db.select({ id: restaurantTable.id })
    .from(restaurantTable).where(eq(restaurantTable.number, body.number)).limit(1);
  if (existing) throw new BadRequestError(`Table number ${body.number} already exists`);

  const [created] = await db.insert(restaurantTable).values(body).returning();
  logAudit({ user: c.var.user, action: "TABLE_CREATED", resourceType: "table", resourceId: created.id, newValue: created });
  broadcast({ type: "table_updated", payload: { id: created.id, number: created.number,
    status: created.status, seatedAt: null, sessionId: null, itemCount: 0, grandTotalPaise: 0 } });
  return c.json(created, 201);
});

adminTablesRouter.patch("/:id", zValidator("json", UpdateTableSchema), async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  const body = c.req.valid("json");
  const [existing] = await db.select().from(restaurantTable).where(eq(restaurantTable.id, id)).limit(1);
  if (!existing) throw new NotFoundError("Table");
  if (existing.status !== "empty" && body.active === false)
    throw new BadRequestError("Cannot deactivate a table with an open session");

  const [updated] = await db.update(restaurantTable)
    .set({ ...body, updatedAt: new Date() }).where(eq(restaurantTable.id, id)).returning();
  logAudit({ user: c.var.user, action: "TABLE_UPDATED", resourceType: "table", resourceId: id, oldValue: existing, newValue: body });
  return c.json(updated);
});

adminTablesRouter.patch("/:id/position", zValidator("json", PositionSchema), async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  const { posX, posY } = c.req.valid("json");
  const [updated] = await db.update(restaurantTable)
    .set({ posX, posY, updatedAt: new Date() }).where(eq(restaurantTable.id, id)).returning();
  if (!updated) throw new NotFoundError("Table");
  return c.json(updated);
});

adminTablesRouter.delete("/:id", async (c) => {
  const id = parseInt(c.req.param("id"), 10);
  const [existing] = await db.select().from(restaurantTable).where(eq(restaurantTable.id, id)).limit(1);
  if (!existing) throw new NotFoundError("Table");
  if (existing.status !== "empty") throw new BadRequestError("Cannot delete a table with an active session");
  await db.update(restaurantTable).set({ active: false, updatedAt: new Date() }).where(eq(restaurantTable.id, id));
  logAudit({ user: c.var.user, action: "TABLE_DELETED", resourceType: "table", resourceId: id });
  return c.body(null, 204);
});
