/**
 * packages/api/src/middleware/errors.ts  — v2
 * Added UnauthorizedError (401) and ForbiddenError (403)
 */

import type { Context, Next } from "hono";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly code?: string
  ) { super(message); this.name = "AppError"; }
}

export class ConflictError     extends AppError { constructor(m = "Stale version — refresh and retry") { super(409, m, "STALE_VERSION"); } }
export class NotFoundError     extends AppError { constructor(r = "Resource") { super(404, `${r} not found`, "NOT_FOUND"); } }
export class BadRequestError   extends AppError { constructor(m: string) { super(400, m, "BAD_REQUEST"); } }
export class UnauthorizedError extends AppError { constructor(m = "Authentication required") { super(401, m, "UNAUTHORIZED"); } }
export class ForbiddenError    extends AppError { constructor(m = "Insufficient permissions") { super(403, m, "FORBIDDEN"); } }
export class TooManyRequests   extends AppError { constructor(m = "Rate limit exceeded") { super(429, m, "RATE_LIMITED"); } }

export function errorHandler(err: Error, c: Context) {
  if (err instanceof AppError) {
    return c.json({ error: err.message, code: err.code }, err.statusCode as 400|401|403|404|409|429|500);
  }
  if (err instanceof ZodError) {
    return c.json({ error: "Validation failed", code: "VALIDATION_ERROR", issues: err.issues }, 400);
  }
  console.error("[unhandled]", err);
  return c.json({ error: "Internal server error", code: "INTERNAL_ERROR" }, 500);
}

export async function requestLogger(c: Context, next: Next) {
  const start = Date.now();
  await next();
  const ms = Date.now() - start;
  const color = c.res.status >= 400 ? "\x1b[31m" : "\x1b[32m";
  const user  = (c.var as { user?: { email?: string } }).user;
  const who   = user?.email ? ` [${user.email}]` : "";
  console.log(`${color}${c.req.method}\x1b[0m ${c.req.path}${who} ${c.res.status} ${ms}ms`);
}
