/**
 * packages/api/src/routes/tables.ts  — v2
 * Requires auth. Filters to active tables only.
 */

import { Hono } from "hono";
import { readPool } from "@rms/shared";
import type { TableSummary } from "@rms/shared";
import { requireAuth } from "../middleware/auth.js";

export const tablesRouter = new Hono();
tablesRouter.use("*", requireAuth());

tablesRouter.get("/", async (c) => {
  const rows = await readPool<{
    id: number; number: number; status: string; label: string | null;
    section: string | null; capacity: number; pos_x: number; pos_y: number;
    seated_at: string | null; session_id: string | null;
    item_count: string; grand_total_paise: string;
  }[]>`
    WITH session_totals AS MATERIALIZED (
      SELECT
        oi.session_id,
        SUM(oi.qty)                        AS item_count,
        SUM(oi.qty * oi.unit_price_paise)  AS subtotal_paise
      FROM order_item oi GROUP BY oi.session_id
    )
    SELECT
      t.id, t.number, t.status, t.label, t.section, t.capacity, t.pos_x, t.pos_y, t.seated_at,
      s.id                                                AS session_id,
      COALESCE(st.item_count, 0)                         AS item_count,
      COALESCE(ROUND(st.subtotal_paise * 1.05), 0)      AS grand_total_paise
    FROM restaurant_table t
    LEFT JOIN session s        ON s.table_id = t.id AND s.status = 'open'
    LEFT JOIN session_totals st ON st.session_id = s.id
    WHERE t.active = true
    ORDER BY t.number
  `;

  const summaries: TableSummary[] = rows.map(r => ({
    id: r.id, number: r.number, status: r.status as TableSummary["status"],
    label: r.label, section: r.section, capacity: r.capacity,
    posX: r.pos_x, posY: r.pos_y,
    seatedAt: r.seated_at, sessionId: r.session_id,
    itemCount: Number(r.item_count), grandTotalPaise: Number(r.grand_total_paise),
  }));

  c.header("Cache-Control", "public, max-age=2, stale-while-revalidate=5");
  return c.json(summaries);
});
