/**
 * packages/api/src/routes/bill.ts
 *
 * GET  /api/bills/:id           — fetch a bill with full line items
 * POST /api/bills/:id/reprint   — flag for reprint + audit
 *
 * Bill generation itself stays in sessions.ts (POST /api/sessions/:id/bill)
 * This router handles bill retrieval and reprinting only.
 */

import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { db, pool, bill, session, orderItem, menuItem, restaurantConfig } from "@rms/shared";
import { requireAuth } from "../middleware/auth.js";
import { NotFoundError } from "../middleware/errors.js";
import { logAudit } from "../middleware/audit.js";

export const billRouter = new Hono();
billRouter.use("*", requireAuth());

billRouter.get("/:id", async (c) => {
  const id = c.req.param("id");

  const rows = await pool<{
    bill_id: string; invoice_number: string | null; table_number: number;
    customer_phone: string | null; subtotal_paise: number; discount_paise: number;
    cgst_paise: number; sgst_paise: number; service_charge_paise: number;
    grand_total_paise: number; payment_mode: string; created_at: string; paid_at: string | null;
    item_id: string | null; menu_item_name: string | null; qty: number | null;
    unit_price_paise: number | null; modifier_selections: unknown;
    restaurant_name: string; restaurant_address: string | null;
    restaurant_phone: string | null; gstin: string | null;
    hsn_code: string | null; cgst_rate: number; sgst_rate: number;
  }[]>`
    SELECT
      b.id              AS bill_id,
      b.invoice_number,
      b.table_number,
      b.customer_phone,
      b.subtotal_paise,
      b.discount_paise,
      b.cgst_paise,
      b.sgst_paise,
      b.service_charge_paise,
      b.grand_total_paise,
      b.payment_mode,
      b.created_at,
      b.paid_at,
      oi.id             AS item_id,
      mi.name           AS menu_item_name,
      oi.qty,
      oi.unit_price_paise,
      oi.modifier_selections,
      COALESCE(rc.name, 'Restaurant')     AS restaurant_name,
      rc.address        AS restaurant_address,
      rc.phone          AS restaurant_phone,
      rc.gstin,
      rc.hsn_code,
      COALESCE(rc.cgst_rate, 2.5)        AS cgst_rate,
      COALESCE(rc.sgst_rate, 2.5)        AS sgst_rate
    FROM bill b
    LEFT JOIN session s  ON s.id = b.session_id
    LEFT JOIN order_item oi ON oi.session_id = s.id
    LEFT JOIN menu_item mi  ON mi.id = oi.menu_item_id
    CROSS JOIN LATERAL (SELECT * FROM restaurant_config LIMIT 1) rc
    WHERE b.id = ${id}
    ORDER BY oi.added_at ASC
  `;

  if (!rows.length) throw new NotFoundError("Bill");

  const r = rows[0];
  const items = rows
    .filter(row => row.item_id !== null)
    .map(row => ({
      name:        row.menu_item_name!,
      qty:         row.qty!,
      unitPricePaise: row.unit_price_paise!,
      lineTotalPaise: row.qty! * row.unit_price_paise!,
      modifiers:   row.modifier_selections ?? [],
    }));

  return c.json({
    id: r.bill_id,
    invoiceNumber: r.invoice_number,
    tableNumber:   r.table_number,
    customerPhone: r.customer_phone,
    restaurant: {
      name:    r.restaurant_name,
      address: r.restaurant_address,
      phone:   r.restaurant_phone,
      gstin:   r.gstin,
      hsnCode: r.hsn_code,
      cgstRate: r.cgst_rate,
      sgstRate: r.sgst_rate,
    },
    items,
    subtotalPaise:       r.subtotal_paise,
    discountPaise:       r.discount_paise,
    cgstPaise:           r.cgst_paise,
    sgstPaise:           r.sgst_paise,
    serviceChargePaise:  r.service_charge_paise,
    grandTotalPaise:     r.grand_total_paise,
    paymentMode:         r.payment_mode,
    createdAt:           r.created_at,
    paidAt:              r.paid_at,
  });
});

billRouter.post("/:id/reprint", async (c) => {
  const id = c.req.param("id");
  const [b] = await db.select({ id: bill.id }).from(bill).where(eq(bill.id, id)).limit(1);
  if (!b) throw new NotFoundError("Bill");
  logAudit({ user: c.var.user, action: "BILL_REPRINTED", resourceType: "bill", resourceId: id });
  // In production: trigger thermal printer here
  return c.json({ ok: true, message: "Reprint queued" });
});
