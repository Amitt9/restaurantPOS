/**
 * packages/api/src/routes/admin/audit.ts
 * OWNER + MANAGER — audit log viewer
 *
 * GET /api/admin/audit?userId=&action=&dateFrom=&dateTo=&limit=&offset=
 */

import { Hono } from "hono";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, auditLog } from "@rms/shared";
import { requireAuth } from "../../middleware/auth.js";

export const adminAuditRouter = new Hono();
adminAuditRouter.use("*", requireAuth(["OWNER","MANAGER"]));

adminAuditRouter.get("/", async (c) => {
  const { userId, action, dateFrom, dateTo, limit = "50", offset = "0" } = c.req.query();

  const conditions = [];
  if (userId)   conditions.push(eq(auditLog.userId, userId));
  if (action)   conditions.push(eq(auditLog.action, action as never));
  if (dateFrom) conditions.push(gte(auditLog.createdAt, new Date(dateFrom)));
  if (dateTo)   conditions.push(lte(auditLog.createdAt, new Date(dateTo)));

  const rows = await db.select().from(auditLog)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(auditLog.createdAt))
    .limit(Math.min(parseInt(limit, 10), 200))
    .offset(parseInt(offset, 10));

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(auditLog)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return c.json({ rows, total: count, limit: parseInt(limit, 10), offset: parseInt(offset, 10) });
});
