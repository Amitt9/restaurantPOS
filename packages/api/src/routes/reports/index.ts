/**
 * packages/api/src/routes/reports/index.ts
 * OWNER + MANAGER — analytics
 *
 * GET /api/reports/daily?date=YYYY-MM-DD
 * GET /api/reports/range?from=YYYY-MM-DD&to=YYYY-MM-DD
 * GET /api/reports/monthly?month=YYYY-MM
 * GET /api/reports/yearly?year=YYYY
 * GET /api/reports/items?from=&to=
 * POST /api/reports/refresh  — recompute daily cache for a date
 */

import { Hono } from "hono";
import { and, asc, between, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db, pool, readPool, bill, session, orderItem, menuItem, dailySalesCache } from "@rms/shared";
import { requireAuth } from "../../middleware/auth.js";
import { BadRequestError } from "../../middleware/errors.js";

export const reportsRouter = new Hono();
reportsRouter.use("*", requireAuth(["OWNER","MANAGER"]));

// ── Helper: compute totals for a date range using readPool ─────────
async function computeRange(from: string, to: string) {
  const rows = await readPool<{
    total_bills: string; total_covers: string;
    subtotal_paise: string; gst_paise: string; grand_total_paise: string;
    by_payment: string;
  }[]>`
    SELECT
      COUNT(b.id)::int                          AS total_bills,
      COUNT(DISTINCT b.session_id)::int         AS total_covers,
      COALESCE(SUM(b.subtotal_paise),0)::bigint AS subtotal_paise,
      COALESCE(SUM(b.cgst_paise + b.sgst_paise),0)::bigint AS gst_paise,
      COALESCE(SUM(b.grand_total_paise),0)::bigint AS grand_total_paise,
      json_agg(json_build_object('mode', b.payment_mode, 'count', 1, 'total', b.grand_total_paise)) AS by_payment
    FROM bill b
    WHERE b.created_at::date BETWEEN ${from} AND ${to}
  `;
  return rows[0];
}

// ── GET /api/reports/daily ─────────────────────────────────────────
reportsRouter.get("/daily", async (c) => {
  const date = c.req.query("date") ?? new Date().toISOString().slice(0,10);

  // Try cache first
  const [cached] = await db.select().from(dailySalesCache).where(eq(dailySalesCache.date, date)).limit(1);
  if (cached && new Date().getTime() - new Date(cached.computedAt).getTime() < 3_600_000) {
    return c.json({ ...cached, cached: true });
  }

  // Compute live
  const data = await buildDailySummary(date);
  return c.json({ ...data, cached: false });
});

// ── GET /api/reports/range ─────────────────────────────────────────
reportsRouter.get("/range", async (c) => {
  const { from, to } = c.req.query();
  if (!from || !to) throw new BadRequestError("from and to query params required (YYYY-MM-DD)");

  const rows = await readPool<{
    date: string; bills: string; revenue: string; covers: string;
  }[]>`
    SELECT
      b.created_at::date::text AS date,
      COUNT(b.id)::int         AS bills,
      SUM(b.grand_total_paise)::bigint AS revenue,
      COUNT(DISTINCT b.session_id)::int AS covers
    FROM bill b
    WHERE b.created_at::date BETWEEN ${from} AND ${to}
    GROUP BY b.created_at::date
    ORDER BY date ASC
  `;

  const summary = await computeRange(from, to);

  return c.json({
    from, to,
    totalBills:      Number(summary.total_bills),
    totalCovers:     Number(summary.total_covers),
    subtotalPaise:   Number(summary.subtotal_paise),
    gstPaise:        Number(summary.gst_paise),
    grandTotalPaise: Number(summary.grand_total_paise),
    avgBillPaise:    Number(summary.total_bills) > 0
      ? Math.round(Number(summary.grand_total_paise) / Number(summary.total_bills))
      : 0,
    daily: rows.map(r => ({
      date: r.date,
      bills: Number(r.bills),
      revenuePaise: Number(r.revenue),
      covers: Number(r.covers),
    })),
  });
});

// ── GET /api/reports/monthly ───────────────────────────────────────
reportsRouter.get("/monthly", async (c) => {
  const month = c.req.query("month") ?? new Date().toISOString().slice(0,7);
  const [year, mon] = month.split("-");
  const from = `${month}-01`;
  const to   = new Date(parseInt(year,10), parseInt(mon,10), 0).toISOString().slice(0,10);
  return reportsRouter.request(`/range?from=${from}&to=${to}`, {}, c.env);
});

// ── GET /api/reports/yearly ────────────────────────────────────────
reportsRouter.get("/yearly", async (c) => {
  const year = c.req.query("year") ?? new Date().getFullYear().toString();

  const rows = await readPool<{ month: string; bills: string; revenue: string; covers: string }[]>`
    SELECT
      TO_CHAR(b.created_at, 'YYYY-MM')   AS month,
      COUNT(b.id)::int                   AS bills,
      SUM(b.grand_total_paise)::bigint   AS revenue,
      COUNT(DISTINCT b.session_id)::int  AS covers
    FROM bill b
    WHERE EXTRACT(year FROM b.created_at) = ${parseInt(year,10)}
    GROUP BY month ORDER BY month ASC
  `;

  const summary = await computeRange(`${year}-01-01`, `${year}-12-31`);

  return c.json({
    year,
    totalBills:      Number(summary.total_bills),
    grandTotalPaise: Number(summary.grand_total_paise),
    gstPaise:        Number(summary.gst_paise),
    avgBillPaise:    Number(summary.total_bills) > 0
      ? Math.round(Number(summary.grand_total_paise) / Number(summary.total_bills)) : 0,
    monthly: rows.map(r => ({
      month: r.month,
      bills: Number(r.bills),
      revenuePaise: Number(r.revenue),
      covers: Number(r.covers),
    })),
  });
});

// ── GET /api/reports/items ─────────────────────────────────────────
reportsRouter.get("/items", async (c) => {
  const { from, to } = c.req.query();
  if (!from || !to) throw new BadRequestError("from and to query params required");

  const rows = await readPool<{
    menu_item_id: number; name: string; category: string;
    total_qty: string; total_revenue: string; order_count: string;
  }[]>`
    SELECT
      oi.menu_item_id,
      mi.name,
      mi.category,
      SUM(oi.qty)::int                            AS total_qty,
      SUM(oi.qty * oi.unit_price_paise)::bigint   AS total_revenue,
      COUNT(DISTINCT oi.session_id)::int          AS order_count
    FROM order_item oi
    JOIN menu_item mi ON mi.id = oi.menu_item_id
    JOIN session s    ON s.id  = oi.session_id
    WHERE s.status = 'billed'
      AND oi.added_at::date BETWEEN ${from} AND ${to}
    GROUP BY oi.menu_item_id, mi.name, mi.category
    ORDER BY total_revenue DESC
  `;

  return c.json(rows.map(r => ({
    menuItemId:     r.menu_item_id,
    name:           r.name,
    category:       r.category,
    totalQty:       Number(r.total_qty),
    totalRevenue:   Number(r.total_revenue),
    orderCount:     Number(r.order_count),
  })));
});

// ── POST /api/reports/refresh ──────────────────────────────────────
reportsRouter.post("/refresh", async (c) => {
  const { date } = await c.req.json().catch(() => ({}));
  const target = date ?? new Date().toISOString().slice(0,10);
  const data = await buildDailySummary(target);
  return c.json({ ...data, refreshed: true });
});

// ── Builder ────────────────────────────────────────────────────────
async function buildDailySummary(date: string) {
  const [summary] = await readPool<{
    total_bills: string; total_covers: string;
    subtotal_paise: string; gst_paise: string; grand_total_paise: string;
  }[]>`
    SELECT
      COUNT(b.id)::int                                      AS total_bills,
      COUNT(DISTINCT b.session_id)::int                     AS total_covers,
      COALESCE(SUM(b.subtotal_paise),0)::bigint             AS subtotal_paise,
      COALESCE(SUM(b.cgst_paise + b.sgst_paise),0)::bigint AS gst_paise,
      COALESCE(SUM(b.grand_total_paise),0)::bigint          AS grand_total_paise
    FROM bill b WHERE b.created_at::date = ${date}
  `;

  const topItems = await readPool<{ name: string; qty: string; revenue: string }[]>`
    SELECT mi.name, SUM(oi.qty)::int AS qty, SUM(oi.qty * oi.unit_price_paise)::bigint AS revenue
    FROM order_item oi
    JOIN menu_item mi ON mi.id = oi.menu_item_id
    JOIN session s    ON s.id  = oi.session_id
    WHERE s.status = 'billed' AND oi.added_at::date = ${date}
    GROUP BY mi.name ORDER BY revenue DESC LIMIT 10
  `;

  const byHour = await readPool<{ hour: string; bills: string; revenue: string }[]>`
    SELECT EXTRACT(hour FROM created_at)::int AS hour,
           COUNT(*)::int AS bills,
           SUM(grand_total_paise)::bigint AS revenue
    FROM bill WHERE created_at::date = ${date}
    GROUP BY hour ORDER BY hour
  `;

  const byPayment = await readPool<{ mode: string; count: string; revenue: string }[]>`
    SELECT payment_mode AS mode, COUNT(*)::int AS count, SUM(grand_total_paise)::bigint AS revenue
    FROM bill WHERE created_at::date = ${date}
    GROUP BY payment_mode
  `;

  const totalBills = Number(summary.total_bills);
  const grandTotal = Number(summary.grand_total_paise);

  const data = {
    date,
    totalBills,
    totalCovers:     Number(summary.total_covers),
    subtotalPaise:   Number(summary.subtotal_paise),
    gstPaise:        Number(summary.gst_paise),
    grandTotalPaise: grandTotal,
    avgBillPaise:    totalBills > 0 ? Math.round(grandTotal / totalBills) : 0,
    topItems:        topItems.map(r => ({ name: r.name, qty: Number(r.qty), revenuePaise: Number(r.revenue) })),
    byHour:          byHour.map(r => ({ hour: Number(r.hour), bills: Number(r.bills), revenuePaise: Number(r.revenue) })),
    byPaymentMode:   byPayment.map(r => ({ mode: r.mode, count: Number(r.count), revenuePaise: Number(r.revenue) })),
    computedAt:      new Date().toISOString(),
  };

  // Upsert into cache
  await pool`
    INSERT INTO daily_sales_cache
      (date, total_bills, total_covers, subtotal_paise, gst_paise, grand_total_paise,
       avg_bill_paise, top_items, by_hour, by_payment_mode, computed_at)
    VALUES (
      ${data.date}, ${data.totalBills}, ${data.totalCovers}, ${data.subtotalPaise},
      ${data.gstPaise}, ${data.grandTotalPaise}, ${data.avgBillPaise},
      ${JSON.stringify(data.topItems)}::jsonb,
      ${JSON.stringify(data.byHour)}::jsonb,
      ${JSON.stringify(data.byPaymentMode)}::jsonb,
      NOW()
    )
    ON CONFLICT (date) DO UPDATE SET
      total_bills = EXCLUDED.total_bills,
      total_covers = EXCLUDED.total_covers,
      subtotal_paise = EXCLUDED.subtotal_paise,
      gst_paise = EXCLUDED.gst_paise,
      grand_total_paise = EXCLUDED.grand_total_paise,
      avg_bill_paise = EXCLUDED.avg_bill_paise,
      top_items = EXCLUDED.top_items,
      by_hour = EXCLUDED.by_hour,
      by_payment_mode = EXCLUDED.by_payment_mode,
      computed_at = NOW()
  `;

  return data;
}
