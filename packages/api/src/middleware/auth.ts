/**
 * packages/api/src/middleware/auth.ts
 *
 * requireAuth(roles?)  — Hono middleware that validates the Bearer token
 *                        and optionally enforces role(s).
 *
 * Usage:
 *   router.get("/", requireAuth(), handler)            // any authenticated user
 *   router.post("/", requireAuth(["OWNER"]), handler)  // OWNER only
 *   router.patch("/", requireAuth(["OWNER","MANAGER"]), handler)
 *
 * The verified claims are attached to c.var.user for use in route handlers.
 */

import type { Context, Next } from "hono";
import { verifyAccessToken, type JwtClaims } from "@rms/shared";
import { UnauthorizedError, ForbiddenError } from "./errors.js";

// Extend Hono's context variable map
declare module "hono" {
  interface ContextVariableMap {
    user: JwtClaims;
  }
}

export function requireAuth(roles?: Array<"OWNER" | "MANAGER" | "OPERATOR">) {
  return async (c: Context, next: Next) => {
    const authHeader = c.req.header("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      throw new UnauthorizedError("Missing or malformed Authorization header");
    }

    const token = authHeader.slice(7);
    let claims: JwtClaims;

    try {
      claims = await verifyAccessToken(token);
    } catch {
      throw new UnauthorizedError("Invalid or expired access token");
    }

    if (roles && roles.length > 0 && !roles.includes(claims.role)) {
      throw new ForbiddenError(
        `Role '${claims.role}' is not permitted for this action. Required: ${roles.join(" or ")}`
      );
    }

    c.set("user", claims);
    await next();
  };
}
