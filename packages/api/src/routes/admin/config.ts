/**
 * packages/api/src/routes/admin/config.ts
 * OWNER only — restaurant config (GST details, branding)
 *
 * GET   /api/admin/config
 * PATCH /api/admin/config
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, restaurantConfig } from "@rms/shared";
import { requireAuth } from "../../middleware/auth.js";
import { logAudit } from "../../middleware/audit.js";

export const adminConfigRouter = new Hono();
adminConfigRouter.use("*", requireAuth(["OWNER"]));

const ConfigSchema = z.object({
  name:           z.string().min(1).max(120).optional(),
  address:        z.string().max(500).optional(),
  phone:          z.string().max(20).optional(),
  email:          z.string().email().optional(),
  gstin:          z.string().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid GSTIN format").optional().or(z.literal("")),
  fssaiNumber:    z.string().max(20).optional(),
  hsnCode:        z.string().max(10).optional(),
  invoicePrefix:  z.string().max(20).optional(),
  cgstRate:       z.number().min(0).max(14).optional(),
  sgstRate:       z.number().min(0).max(14).optional(),
  serviceCharge:  z.number().min(0).max(20).optional(),
  logoUrl:        z.string().url().optional().or(z.literal("")),
});

adminConfigRouter.get("/", async (c) => {
  let [config] = await db.select().from(restaurantConfig).limit(1);
  if (!config) {
    // Auto-create default config on first access
    [config] = await db.insert(restaurantConfig).values({}).returning();
  }
  return c.json(config);
});

adminConfigRouter.patch("/", zValidator("json", ConfigSchema), async (c) => {
  const body = c.req.valid("json");
  let [config] = await db.select().from(restaurantConfig).limit(1);
  let updated;
  if (!config) {
    [updated] = await db.insert(restaurantConfig).values(body).returning();
  } else {
    [updated] = await db.update(restaurantConfig)
      .set({ ...body, updatedAt: new Date() }).where(eq(restaurantConfig.id, config.id)).returning();
  }
  logAudit({ user: c.var.user, action: "CONFIG_UPDATED", resourceType: "restaurant_config", resourceId: "1", oldValue: config, newValue: body });
  return c.json(updated);
});
