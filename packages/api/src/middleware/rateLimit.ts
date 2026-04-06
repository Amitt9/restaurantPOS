/**
 * packages/api/src/middleware/rateLimit.ts
 *
 * In-process rate limiting using a sliding window counter.
 * For production with multiple processes, swap the Map store for Redis.
 *
 * Usage:
 *   app.use("/api/auth/*", rateLimit({ limit: 5, windowMs: 60_000 }))   // 5/min
 *   app.use("/api/*",      rateLimit({ limit: 300, windowMs: 60_000 })) // 300/min
 */

import type { Context, Next } from "hono";
import { TooManyRequests } from "./errors.js";

interface RateLimitOptions {
  limit:    number;
  windowMs: number;
  keyFn?:   (c: Context) => string;
}

interface Window { count: number; resetAt: number }

export function rateLimit({ limit, windowMs, keyFn }: RateLimitOptions) {
  const store = new Map<string, Window>();

  // Purge stale entries every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [k, w] of store) {
      if (w.resetAt < now) store.delete(k);
    }
  }, 300_000);

  return async (c: Context, next: Next) => {
    const key = keyFn
      ? keyFn(c)
      : (c.req.header("x-forwarded-for") ?? c.req.header("cf-connecting-ip") ?? "local");

    const now   = Date.now();
    const entry = store.get(key);

    if (!entry || entry.resetAt < now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      c.header("X-RateLimit-Limit",     String(limit));
      c.header("X-RateLimit-Remaining", String(limit - 1));
      return next();
    }

    entry.count++;
    c.header("X-RateLimit-Limit",     String(limit));
    c.header("X-RateLimit-Remaining", String(Math.max(0, limit - entry.count)));
    c.header("X-RateLimit-Reset",     String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > limit) {
      c.header("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      throw new TooManyRequests();
    }

    return next();
  };
}
