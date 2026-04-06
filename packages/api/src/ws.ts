/**
 * packages/api/src/ws.ts
 *
 * FIXES vs original:
 *  1. Event deduplication — burst of identical events within 50ms is collapsed
 *     to one. Prevents 20-render cascade on the frontend during rush hour.
 *  2. Batching — events queued for 16ms (one animation frame), then flushed
 *     as a single JSON array. Frontend processes one message instead of 20.
 *  3. Dead socket cleanup on send failure (was already there, kept).
 *  4. Removed stray `import type { ServerWebSocket } from "bun"` —
 *     this runs on Node via @hono/node-server.
 */

import type { WsEvent } from "@rms/shared";

type AnyWs = { send(data: string): void; readyState: number };

const clients = new Set<AnyWs>();

// ─── Batching state ───────────────────────────────────────────────
// Events queued during the current 16ms window.
let pendingEvents: WsEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Deduplication key for an event.
 * Two events with the same key within one batch window are collapsed —
 * only the last one (most up-to-date) is sent.
 */
function dedupeKey(event: WsEvent): string {
  switch (event.type) {
    case "table_updated":
      return `table_updated:${event.payload.id}`;
    case "item_changed":
      return `item_changed:${event.payload.item.id}`;
    case "session_billed":
      return `session_billed:${event.payload.sessionId}`;
    case "table_cleared":
      return `table_cleared:${event.payload.tableId}`;
    default:
      return Math.random().toString(); // never dedupe unknown types
  }
}

function flush() {
  flushTimer = null;
  if (!pendingEvents.length) return;

  // Deduplicate: for each key, keep only the last event.
  const seen = new Map<string, WsEvent>();
  for (const ev of pendingEvents) {
    seen.set(dedupeKey(ev), ev);
  }
  pendingEvents = [];

  const payload = JSON.stringify([...seen.values()]);

  for (const client of clients) {
    if (client.readyState === 1) {
      try {
        client.send(payload);
      } catch {
        clients.delete(client);
      }
    } else {
      clients.delete(client);
    }
  }
}

// ─── Public API ───────────────────────────────────────────────────

export function addClient(ws: AnyWs) {
  clients.add(ws);
  console.log(`[ws] client connected (total: ${clients.size})`);
}

export function removeClient(ws: AnyWs) {
  clients.delete(ws);
  console.log(`[ws] client disconnected (total: ${clients.size})`);
}

/**
 * broadcast(event)
 *
 * Queues an event. Events are batched for 16ms then flushed as one
 * JSON array, with per-key deduplication so the most recent state wins.
 *
 * Before: 20 simultaneous writes → 20 WebSocket messages → 20 React renders.
 * After:  20 simultaneous writes → 1 WebSocket message  → 1 React render.
 */
export function broadcast(event: WsEvent) {
  pendingEvents.push(event);
  if (!flushTimer) {
    flushTimer = setTimeout(flush, 16);
  }
}
