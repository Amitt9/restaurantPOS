/**
 * packages/api/src/routes/sessions.ts  — v2 (Production)
 *
 * All routes now require authentication.
 * Bill generation creates a GST-compliant invoice with auto-incremented number.
 * Session opening records the operator's user ID.
 */

import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { randomUUID } from "node:crypto";
import { pool, db, session, restaurantTable, bill, orderItem, restaurantConfig,
         acquireTableLock } from "@rms/shared";
import { SeatTableSchema, BillSessionSchema, calcTotals, type SessionDetail } from "@rms/shared";
import { eq, and } from "drizzle-orm";
import { NotFoundError, BadRequestError, ConflictError } from "../middleware/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { logAudit } from "../middleware/audit.js";
import { broadcast } from "../ws.js";

export const sessionsRouter = new Hono();
sessionsRouter.use("*", requireAuth());

// ── POST /api/sessions ─────────────────────────────────────────────
sessionsRouter.post("/", zValidator("json", SeatTableSchema), async (c) => {
  const { tableId } = c.req.valid("json");
  const operator = c.var.user;

  const [tableRow] = await db.select({ number: restaurantTable.number })
    .from(restaurantTable).where(eq(restaurantTable.id, tableId)).limit(1);
  if (!tableRow) throw new NotFoundError("Table");

  let newSession: typeof session.$inferSelect;
  try {
    newSession = await db.transaction(async () => {
      const locked = await acquireTableLock(pool, tableRow.number);
      if (!locked) throw new ConflictError("Table is being updated — retry");

      const [table] = await pool<[{ id: number; status: string; number: number }]>`
        SELECT id, status, number FROM restaurant_table WHERE id = ${tableId} FOR UPDATE
      `;
      if (!table) throw new NotFoundError("Table");

      // Check if there's already an open session for this table
      const [existingSession] = await pool<[{ id: string }]>`
        SELECT id FROM session WHERE table_id = ${tableId} AND status = 'open' LIMIT 1
      `;
      if (existingSession) throw new BadRequestError(`Table ${table.number} already has an open session`);

      const sessionId = randomUUID();
      const [s] = await pool<[typeof session.$inferSelect]>`
        INSERT INTO session (id, table_id, opened_by_user_id, status, version, opened_at)
        VALUES (${sessionId}, ${tableId}, ${operator.userId}, 'open', 0, NOW())
        RETURNING *
      `;
      await pool`UPDATE restaurant_table SET status='occupied', seated_at=NOW(), updated_at=NOW() WHERE id=${tableId}`;
      return s;
    });
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "23505")
      throw new ConflictError("Table already occupied");
    throw err;
  }

  logAudit({ user: operator, action: "SESSION_OPENED", resourceType: "session", resourceId: newSession.id,
             newValue: { tableId, tableNumber: tableRow.number } });
  broadcast({ type: "table_updated", payload: {
    id: tableId, number: tableRow.number, status: "occupied",
    seatedAt: newSession.openedAt.toISOString(), sessionId: newSession.id, itemCount: 0, grandTotalPaise: 0,
  }});
  return c.json(newSession, 201);
});

// ── GET /api/sessions/:id ──────────────────────────────────────────
sessionsRouter.get("/:id", async (c) => {
  const id = c.req.param("id");
  const rows = await pool<{
    session_id: string; table_id: number; table_number: number;
    session_status: string; session_version: number; opened_at: string;
    item_id: string | null; menu_item_id: number | null; menu_item_name: string | null;
    qty: number | null; unit_price_paise: number | null; item_version: number | null; added_at: string | null;
  }[]>`
    SELECT s.id AS session_id, s.table_id, t.number AS table_number,
           s.status AS session_status, s.version AS session_version, s.opened_at,
           oi.id AS item_id, oi.menu_item_id, mi.name AS menu_item_name,
           oi.qty, oi.unit_price_paise, oi.version AS item_version, oi.added_at
    FROM session s
    JOIN restaurant_table t ON t.id = s.table_id
    LEFT JOIN order_item oi ON oi.session_id = s.id
    LEFT JOIN menu_item mi  ON mi.id = oi.menu_item_id
    WHERE s.id = ${id} ORDER BY oi.added_at ASC
  `;
  if (!rows.length) throw new NotFoundError("Session");

  const first = rows[0];
  const items = rows.filter(r => r.item_id !== null).map(r => ({
    id: r.item_id!, sessionId: id, menuItemId: r.menu_item_id!, menuItemName: r.menu_item_name!,
    qty: r.qty!, unitPricePaise: r.unit_price_paise!, lineTotalPaise: r.qty! * r.unit_price_paise!,
    version: r.item_version!, addedAt: r.added_at!,
  }));
  const subtotalPaise = items.reduce((s, i) => s + i.lineTotalPaise, 0);
  const { gstPaise, grandTotalPaise } = calcTotals(subtotalPaise);
  const detail: SessionDetail = {
    id, tableId: first.table_id, tableNumber: first.table_number,
    status: first.session_status as SessionDetail["status"], version: first.session_version,
    openedAt: first.opened_at, items, subtotalPaise, gstPaise, grandTotalPaise,
  };
  return c.json(detail);
});

// ── PATCH /api/sessions/:id/bill ───────────────────────────────────
sessionsRouter.patch("/:id/bill", zValidator("json", BillSessionSchema), async (c) => {
  const id = c.req.param("id");
  const { paymentMode, version: clientVersion } = c.req.valid("json");
  const operator = c.var.user;

  const result = await db.transaction(async () => {
    const [current] = await pool<[{ id: string; version: number; status: string; table_id: number }]>`
      SELECT id, version, status, table_id FROM session WHERE id = ${id} FOR UPDATE
    `;
    if (!current) throw new NotFoundError("Session");
    if (current.status !== "open") throw new BadRequestError("Session already closed");
    if (current.version !== clientVersion) throw new ConflictError();

    // Get config for invoice number generation and tax rates
    const [config] = await pool<[{
      id: number; invoice_prefix: string; current_fy: string; invoice_counter: number;
      cgst_rate: number; sgst_rate: number; service_charge: number;
    }]>`SELECT id, invoice_prefix, current_fy, invoice_counter, cgst_rate, sgst_rate, service_charge
        FROM restaurant_config LIMIT 1`;

    // Compute totals
    const [totals] = await pool<[{ subtotal: string }]>`
      SELECT COALESCE(SUM(qty * unit_price_paise),0) AS subtotal FROM order_item WHERE session_id = ${id}
    `;
    const subtotalPaise = Number(totals?.subtotal ?? 0);
    const cgstRate      = config?.cgst_rate ?? 2.5;
    const sgstRate      = config?.sgst_rate ?? 2.5;
    const cgstPaise     = Math.round(subtotalPaise * cgstRate / 100);
    const sgstPaise     = Math.round(subtotalPaise * sgstRate / 100);
    const svcPaise      = Math.round(subtotalPaise * (config?.service_charge ?? 0) / 100);
    const grandTotal    = subtotalPaise + cgstPaise + sgstPaise + svcPaise;

    // Get table number
    const [tbl] = await pool<[{ number: number }]>`
      SELECT number FROM restaurant_table WHERE id = ${current.table_id}
    `;

    // Auto-increment invoice number
    let invoiceNumber: string | null = null;
    if (config) {
      const newCounter = config.invoice_counter + 1;
      await pool`UPDATE restaurant_config SET invoice_counter = ${newCounter} WHERE id = ${config.id}`;
      invoiceNumber = `${config.invoice_prefix}/${config.current_fy}/${String(newCounter).padStart(4,"0")}`;
    }

    const billId = randomUUID();
    const [newBill] = await pool<[typeof bill.$inferSelect]>`
      INSERT INTO bill (id, session_id, invoice_number, table_number, subtotal_paise,
                        cgst_paise, sgst_paise, service_charge_paise, grand_total_paise,
                        payment_mode, created_by_user_id)
      VALUES (${billId}, ${id}, ${invoiceNumber}, ${tbl?.number ?? 0},
              ${subtotalPaise}, ${cgstPaise}, ${sgstPaise}, ${svcPaise}, ${grandTotal},
              ${paymentMode}, ${operator.userId})
      RETURNING *
    `;

    await pool`UPDATE session SET status='billed', closed_at=NOW() WHERE id=${id}`;
    await pool`UPDATE restaurant_table SET status='billed', updated_at=NOW() WHERE id=${current.table_id}`;

    return { bill: newBill, tableId: current.table_id };
  });

  logAudit({ user: operator, action: "SESSION_BILLED", resourceType: "session", resourceId: id,
             newValue: { billId: result.bill.id, invoiceNumber: result.bill.invoiceNumber, grandTotal: result.bill.grandTotalPaise } });
  broadcast({ type: "session_billed", payload: { sessionId: id, tableId: result.tableId } });
  return c.json(result.bill);
});

// ── DELETE /api/sessions/:id ───────────────────────────────────────
sessionsRouter.delete("/:id", async (c) => {
  const id = c.req.param("id");
  const operator = c.var.user;

  const [current] = await pool<[{ table_id: number; number: number }]>`
    SELECT s.table_id, t.number FROM session s
    JOIN restaurant_table t ON t.id = s.table_id WHERE s.id = ${id} LIMIT 1
  `;
  if (!current) throw new NotFoundError("Session");

  await pool`UPDATE session SET status='cleared', closed_at=NOW() WHERE id=${id}`;
  await pool`UPDATE restaurant_table SET status='empty', seated_at=NULL, updated_at=NOW() WHERE id=${current.table_id}`;

  logAudit({ user: operator, action: "SESSION_CLEARED", resourceType: "session", resourceId: id });
  broadcast({ type: "table_cleared", payload: { tableId: current.table_id, tableNumber: current.number } });
  return c.body(null, 204);
});
