/**
 * packages/api/src/middleware/audit.ts
 *
 * logAudit() — helper called from route handlers to write to audit_log.
 * Fire-and-forget: never awaited on the critical write path.
 */

import { pool } from "@rms/shared";
import type { JwtClaims, JwtPayload } from "@rms/shared";

type AuditAction = string;

interface AuditParams {
  user?:         JwtPayload | JwtClaims | null;
  action:        AuditAction;
  resourceType?: string;
  resourceId?:   string | number;
  oldValue?:     unknown;
  newValue?:     unknown;
  ipAddress?:    string;
}

/** Non-blocking audit write. Never throws — failure is logged, not propagated. */
export function logAudit(p: AuditParams): void {
  pool`
    INSERT INTO audit_log
      (user_id, user_email, action, resource_type, resource_id, old_value, new_value, ip_address)
    VALUES (
      ${p.user?.userId ?? null},
      ${p.user?.email ?? null},
      ${p.action},
      ${p.resourceType ?? null},
      ${p.resourceId != null ? String(p.resourceId) : null},
      ${p.oldValue != null ? JSON.stringify(p.oldValue) : null},
      ${p.newValue != null ? JSON.stringify(p.newValue) : null},
      ${p.ipAddress ?? null}
    )
  `.catch(err => console.error("[audit]", err));
}
