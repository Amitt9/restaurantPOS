/**
 * packages/api/src/index.ts  — v2 (Production)
 *
 * Mounts all routers with:
 *  - Rate limiting (5/min on auth, 300/min everywhere else)
 *  - CORS with credentials support
 *  - JWT authentication middleware per router
 *  - Audit logging
 *  - WebSocket
 */
import { config } from "dotenv";
config();
import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";
import { createNodeWebSocket } from "@hono/node-ws";

import { tablesRouter }      from "./routes/tables.js";
import { sessionsRouter }    from "./routes/sessions.js";
import { itemsRouter }       from "./routes/items.js";
import { menuRouter }        from "./routes/menu.js";
import { kotRouter }         from "./routes/kot.js";
import { billRouter }        from "./routes/bill.js";
import { authRouter }        from "./routes/auth.js";
import { reportsRouter }     from "./routes/reports/index.js";
import { adminUsersRouter }  from "./routes/admin/users.js";
import { adminTablesRouter } from "./routes/admin/tables.js";
import { adminMenuRouter }   from "./routes/admin/menu.js";
import { adminConfigRouter } from "./routes/admin/config.js";
import { adminAuditRouter }  from "./routes/admin/audit.js";

import { errorHandler, requestLogger } from "./middleware/errors.js";
import { rateLimit }                   from "./middleware/rateLimit.js";
import { addClient, removeClient }     from "./ws.js";

const app = new Hono();

// ── Global middleware ─────────────────────────────────────────────
app.use("*", cors({
  origin:          process.env.CORS_ORIGIN ?? "http://localhost:5173",
  allowMethods:    ["GET","POST","PATCH","DELETE","OPTIONS"],
  allowHeaders:    ["Content-Type","Authorization"],
  exposeHeaders:   ["X-RateLimit-Limit","X-RateLimit-Remaining","X-RateLimit-Reset"],
  credentials:     true,
  maxAge:          600,
}));

app.use("*", requestLogger);

// ── Rate limits ───────────────────────────────────────────────────
// Strict on auth endpoints — 10 attempts/min per IP
app.use("/api/auth/login",   rateLimit({ limit: 10,  windowMs: 60_000 }));
app.use("/api/auth/refresh", rateLimit({ limit: 30,  windowMs: 60_000 }));
// Generous on operational endpoints — 600/min (10/sec) per authenticated user
app.use("/api/*", rateLimit({
  limit: 600, windowMs: 60_000,
  keyFn: (c) => {
    // Key by user ID if authenticated, else by IP
    const auth = c.req.header("Authorization");
    if (auth) return `user:${auth.slice(-16)}`; // last 16 chars of token as proxy
    return c.req.header("x-forwarded-for") ?? "local";
  },
}));

// ── Health check ──────────────────────────────────────────────────
app.get("/health", (c) => c.json({ status: "ok", ts: new Date().toISOString(), version: "2.0.0" }));

// ── Auth routes (public) ──────────────────────────────────────────
app.route("/api/auth", authRouter);

// ── Operator routes (require auth, enforced per-router) ───────────
app.route("/api/tables",   tablesRouter);
app.route("/api/menu",     menuRouter);
app.route("/api/bills",    billRouter);
app.route("/api/sessions", sessionsRouter);

// Items and KOT nested under sessions
const sessionSubRouter = new Hono();
sessionSubRouter.route("/:id/items", itemsRouter);
sessionSubRouter.route("/:id/kot",   kotRouter);
app.route("/api/sessions", sessionSubRouter);

// ── Admin routes (OWNER/MANAGER, enforced per-router) ─────────────
app.route("/api/admin/users",   adminUsersRouter);
app.route("/api/admin/tables",  adminTablesRouter);
app.route("/api/admin/menu",    adminMenuRouter);
app.route("/api/admin/config",  adminConfigRouter);
app.route("/api/admin/audit",   adminAuditRouter);

// ── Reports (OWNER/MANAGER, enforced in router) ───────────────────
app.route("/api/reports", reportsRouter);

// ── WebSocket ─────────────────────────────────────────────────────
const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });
app.get("/ws", upgradeWebSocket(() => ({
  onOpen(_: Event, ws: any) { addClient(ws); },
  onClose(_: Event, ws: any) { removeClient(ws); },
  onError(evt: Event, ws: any) { console.error("[ws error]", evt, ws); },
})));

// ── Error handler (must be last) ──────────────────────────────────
app.onError(errorHandler);

// ── Start ─────────────────────────────────────────────────────────
const PORT = Number(process.env.PORT ?? 3001);
const server = serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`\n🍽️  RestaurantOS API v2.0`);
  console.log(`   http://localhost:${info.port}`);
  console.log(`   ws://localhost:${info.port}/ws`);
  console.log(`   NODE_ENV: ${process.env.NODE_ENV ?? "development"}\n`);
});
injectWebSocket(server);

export default app;
